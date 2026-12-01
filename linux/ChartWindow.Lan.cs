using System.Net.Sockets;
using System.Text.Json;
using SailwindChartroom.Lan;

namespace SailwindChartroom.Linux;

internal sealed partial class ChartWindow : ILanEvents
{
    private DeviceStore? devices;
    private LanServer? lan;
    private string? lanError;
    private (string Code, string Url, string Address, DateTime Expires, string Qr)? pairingShown;
    private readonly Dictionary<string, List<string>> deviceLogs = [];

    private void StartDevices()
    {
        devices = new DeviceStore(store.Folder);
        devices.Load();
        if (devices.Enabled) StartLan();
    }

    private void StartLan()
    {
        lanError = null;
        var server = new LanServer(devices!, this);
        try
        {
            server.Start();
            lan = server;
        }
        catch (SocketException)
        {
            server.Dispose();
            lanError = $"Another program is using port {LanServer.DefaultPort}, so devices can't connect. Close that program, then turn Allow mobile devices on this network off and on again.";
        }
    }

    private void StopLan()
    {
        lan?.Dispose();
        lan = null;
        pairingShown = null;
    }

    private void HandleDevicesMessage(HostMessage message)
    {
        if (devices is null) return;
        switch (message)
        {
            case HostMessage.DevicesOpen:
                break;
            case HostMessage.DevicesEnable enable:
                devices.SetEnabled(enable.Enabled);
                if (enable.Enabled && lan is null) StartLan();
                if (!enable.Enabled) StopLan();
                break;
            case HostMessage.DevicesPair pair when lan is not null:
                var addresses = LanHostHelper.LocalAddresses();
                string address = addresses.Contains(pair.Address) ? pair.Address : addresses.FirstOrDefault() ?? "";
                if (address.Length == 0) break;
                string code = devices.StartPairing(DateTime.UtcNow);
                string url = $"http://{address}:{lan.Port}/#pair={code}";
                pairingShown = (code, url, address, DateTime.UtcNow + DeviceStore.CodeLifetime, LanHostHelper.QrImage(url));
                break;
            case HostMessage.DevicesPairStop:
                devices.StopPairing();
                pairingShown = null;
                break;
            case HostMessage.DevicesRename rename:
                devices.Rename(rename.Id, rename.Name);
                break;
            case HostMessage.DevicesRemove remove:
                devices.Remove(remove.Id);
                lan?.Disconnect(remove.Id);
                break;
            case HostMessage.SyncSend send:
                lan?.Send(send.DeviceId, send.Message);
                return;
            case HostMessage.SyncBroadcast broadcast:
                lan?.Broadcast($$"""{"type":"ops","ops":{{broadcast.Ops}}}""");
                return;
        }
        PostDevicesState();
    }

    private void PostDevicesState()
    {
        if (devices is null) return;
        if (pairingShown is { } shown && (DateTime.UtcNow > shown.Expires || lan is null || !devices.Pairing)) pairingShown = null;
        var connected = lan?.Connected ?? [];
        Post(new
        {
            type = "devices-state",
            enabled = devices.Enabled,
            running = lan is not null,
            error = lanError,
            port = LanServer.DefaultPort,
            addresses = LanHostHelper.LocalAddresses(),
            devices = devices.Devices.Select(device => new { id = device.Id, name = device.Name, lastSeen = device.LastSeen.ToString("o"), connected = connected.Contains(device.Id) }),
            pairing = pairingShown is { } pairing ? new { code = pairing.Code, url = pairing.Url, address = pairing.Address, expires = pairing.Expires.ToString("o"), qr = pairing.Qr } : null
        });
    }

    private void ReplayDevices()
    {
        foreach (string deviceId in lan?.Connected ?? []) Post(new { type = "device-joined", deviceId });
    }

    private void TellDevicesFollowing() =>
        lan?.Broadcast(follower is null
            ? """{"type":"track-stopped"}"""
            : JsonSerializer.Serialize(new { type = "track-following", name = follower.FileName, chartId = followedChartId }));

    private void HandleDeviceMessage(string deviceId, string json)
    {
        JsonElement root;
        try
        {
            using var document = JsonDocument.Parse(json);
            root = document.RootElement.Clone();
        }
        catch (JsonException) { return; }
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("type", out var type) || type.ValueKind != JsonValueKind.String) return;
        switch (type.GetString())
        {
            case "ops" or "missing-answer":
                Post(new { type = "device-message", deviceId, message = root });
                break;
            case "follow-track" when root.TryGetProperty("chartId", out var chart) && chart.ValueKind == JsonValueKind.String:
                if (root.TryGetProperty("log", out var log) && log.TryGetInt32(out int index))
                {
                    if (deviceLogs.TryGetValue(deviceId, out var offered) && index >= 0 && index < offered.Count) StartFollowing(offered[index], chart.GetString()!);
                    break;
                }
                string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                var discovered = VoyageLogs.DiscoverLinux(home);
                deviceLogs[deviceId] = discovered.Select(item => item.Path).ToList();
                var logs = discovered.Select((item, id) => new { id, name = item.Name, place = item.Place, modified = item.ModifiedUtc.ToString("o") });
                lan?.Send(deviceId, JsonSerializer.Serialize(new { type = "track-choices", chartId = chart.GetString(), logs }));
                break;
            case "stop-track":
                StopFollowing();
                break;
        }
    }

    void ILanEvents.Joined(string deviceId, string name) => OnMainThread(() =>
    {
        Post(new { type = "device-joined", deviceId });
        if (follower is not null) lan?.Send(deviceId, JsonSerializer.Serialize(new { type = "track-following", name = follower.FileName, chartId = followedChartId, resumed = true }));
        PostDevicesState();
    });

    void ILanEvents.Left(string deviceId) => OnMainThread(() =>
    {
        Post(new { type = "device-left", deviceId });
        PostDevicesState();
    });

    void ILanEvents.Message(string deviceId, string json) => OnMainThread(() => HandleDeviceMessage(deviceId, json));

    void ILanEvents.Denied() => OnMainThread(PostDevicesState);
}

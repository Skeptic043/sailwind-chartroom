using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using QRCoder;

namespace SailwindChartroom.Lan;

/// <summary>Cross-platform network address discovery and QR rendering for Mobile Device Link.</summary>
internal static class LanHostHelper
{
    /// <summary>The IPv4 addresses a device on the same network could reach, those with a gateway first.</summary>
    public static List<string> LocalAddresses() =>
        NetworkInterface.GetAllNetworkInterfaces()
            .Where(adapter => adapter.OperationalStatus == OperationalStatus.Up && adapter.NetworkInterfaceType != NetworkInterfaceType.Loopback)
            .Select(adapter => adapter.GetIPProperties())
            .OrderByDescending(properties => properties.GatewayAddresses.Any(gateway => gateway.Address.AddressFamily == AddressFamily.InterNetwork))
            .SelectMany(properties => properties.UnicastAddresses)
            .Select(unicast => unicast.Address)
            .Where(address => address.AddressFamily == AddressFamily.InterNetwork && LanServer.IsLocalNetwork(address) && !IPAddress.IsLoopback(address) && address.GetAddressBytes()[0] != 169)
            .Select(address => address.ToString())
            .Distinct()
            .ToList();

    public static string QrImage(string text)
    {
        byte[] png = PngByteQRCodeHelper.GetQRCode(text, QRCodeGenerator.ECCLevel.M, 8);
        return "data:image/png;base64," + Convert.ToBase64String(png);
    }
}

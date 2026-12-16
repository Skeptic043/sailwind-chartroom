import Foundation

/// The page chooses the encoding before the player chooses a destination.
public func writeChartExport(named name: String, contents: String, to destination: URL) throws {
    let data: Data
    if name.lowercased().hasSuffix(".png") {
        guard let decoded = Data(base64Encoded: contents) else { throw CocoaError(.fileReadCorruptFile) }
        data = decoded
    } else {
        data = Data(contents.utf8)
    }
    try data.write(to: destination, options: .atomic)
}

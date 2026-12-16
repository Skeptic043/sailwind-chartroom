import Foundation
import XCTest
import ChartroomCore

final class ChartExportTests: XCTestCase {
    func testRenamingDoesNotChangeExportEncoding() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }

        let signature = Data([137, 80, 78, 71, 13, 10, 26, 10])
        for name in ["map", "map.txt"] {
            let url = folder.appendingPathComponent(name)
            try writeChartExport(named: "map.chart.PNG", contents: signature.base64EncodedString(), to: url)
            XCTAssertEqual(try Data(contentsOf: url), signature)
        }
        let url = folder.appendingPathComponent("renamed.png")
        try writeChartExport(named: "map.json", contents: "{}", to: url)
        XCTAssertEqual(try Data(contentsOf: url), Data("{}".utf8))
        XCTAssertThrowsError(try writeChartExport(named: "chart.png", contents: "!", to: url))
        XCTAssertEqual(try Data(contentsOf: url), Data("{}".utf8))
    }
}

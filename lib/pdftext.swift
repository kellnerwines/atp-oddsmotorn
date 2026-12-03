// Skriver ut textraderna i en PDF som JSON: [{"s": sida, "t": text, "x": vänsterkant, "y": underkant}].
// Används av hamta-resultat.mjs för ATP:s lottnings-PDF:er (resultat per omgång står i kolumner).
import Foundation
import PDFKit

guard CommandLine.arguments.count > 1, let doc = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1])) else { exit(1) }
var ut: [[String: Any]] = []
for s in 0..<doc.pageCount {
  guard let sida = doc.page(at: s), let allt = sida.selection(for: sida.bounds(for: .mediaBox)) else { continue }
  for rad in allt.selectionsByLine() {
    let t = (rad.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    if t.isEmpty { continue }
    let b = rad.bounds(for: sida)
    ut.append(["s": s, "t": t, "x": (b.minX * 10).rounded() / 10, "y": (b.minY * 10).rounded() / 10])
  }
}
print(String(data: try! JSONSerialization.data(withJSONObject: ut), encoding: .utf8)!)

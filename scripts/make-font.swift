// Writes font.js, the LED font: swift scripts/make-font.swift <JetBrainsMono .ttf> > font.js
// A text unit is 3 dots. Capitals are 5 units high; a glyph also has 2 units above and 2 below for Turkish marks.
import CoreGraphics
import CoreText
import Foundation

let descriptors = CTFontManagerCreateFontDescriptorsFromURL(URL(fileURLWithPath: CommandLine.arguments[1]) as CFURL) as! [CTFontDescriptor]
let units: [Character: Int] = ["M": 4, "W": 4, " ": 2, ".": 1, ":": 1, "!": 1, "|": 1, "'": 1, ",": 2, ";": 2, "(": 2, ")": 2, "[": 2, "]": 2]
let sizes: [(scale: Int, characters: String)] = [
  (1, "ABCDEFGHIJKLMNOPQRSTUVWXYZÇĞİÖŞÜ0123456789 .,:;-+$%/?!()[]'\"&#|_=*@°~€"), (2, "0123456789-°:.,"), (3, "0123456789:")
]
let over = 8 // samples per dot in each direction

func rows(_ character: Character, _ scale: Int) -> [Int] {
  let dots = 3 * scale, width = (units[character] ?? 3) * dots, height = 9 * dots
  if character == " " { return Array(repeating: 0, count: height) }
  let probe = CTFontCreateWithFontDescriptor(descriptors[0], 1000, nil)
  let font = CTFontCreateWithFontDescriptor(descriptors[0], CGFloat(5 * dots) * 1000 / CTFontGetCapHeight(probe), nil)
  // The font's zero has a mark inside, which fills up at this size.
  var letters = Array(String(character == "0" ? "O" : character).utf16), glyphs = [CGGlyph](repeating: 0, count: letters.count)
  guard CTFontGetGlyphsForCharacters(font, &letters, &glyphs, letters.count), let path = CTFontCreatePathForGlyph(font, glyphs[0], nil) else { fatalError("no glyph for \(character)") }
  let box = path.boundingBoxOfPath
  let squeeze = min(1, CGFloat(width) / box.width)
  let left = ((CGFloat(width) - box.width * squeeze) / 2).rounded(.down)
  let context = CGContext(data: nil, width: width * over, height: height * over, bitsPerComponent: 8, bytesPerRow: width * over, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: 0)!
  context.setShouldAntialias(false)
  context.scaleBy(x: CGFloat(over), y: CGFloat(over))
  context.translateBy(x: left, y: CGFloat(2 * dots))
  context.scaleBy(x: squeeze, y: 1)
  context.translateBy(x: -box.minX, y: 0)
  context.setFillColor(gray: 1, alpha: 1)
  context.addPath(path)
  context.fillPath()
  let data = context.data!.assumingMemoryBound(to: UInt8.self)
  return (0..<height).map { y in
    (0..<width).reduce(0) { bits, x in
      var lit = 0
      for sy in 0..<over { for sx in 0..<over where data[(y * over + sy) * width * over + x * over + sx] > 127 { lit += 1 } }
      return bits << 1 | (lit * 2 >= over * over ? 1 : 0)
    }
  }
}

print("// Made by scripts/make-font.swift. Per size and character: width in text units, then the dot rows as base-36 bit masks.")
print("// Derived from JetBrains Mono, Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono),")
print("// under the SIL Open Font License 1.1 (https://openfontlicense.org).")
var out: [String: [String: String]] = [:]
for (scale, characters) in sizes {
  out[String(scale)] = Dictionary(uniqueKeysWithValues: characters.map { c in
    (String(c), ([units[c] ?? 3] + rows(c, scale)).map { String($0, radix: 36) }.joined(separator: " "))
  })
}
let json = try! JSONSerialization.data(withJSONObject: out, options: [.sortedKeys, .prettyPrinted, .withoutEscapingSlashes])
print("var LED_FONT = " + String(data: json, encoding: .utf8)! + ";")

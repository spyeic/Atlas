// Decodes photographs with ImageIO, turns them upright, and shrinks them with Core Image's Lanczos filter.
// Each output PNG keeps the photograph's colour profile and nothing else: no EXIF, GPS or camera metadata.
// Run by scripts/encrypt-private-photos.mjs:
//   swift scripts/resize-photos.swift <max long edge> <input> <output.png> [<input> <output.png> ...]
import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers

func fail(_ message: String) -> Never {
  FileHandle.standardError.write(Data((message + "\n").utf8))
  exit(1)
}

let args = Array(CommandLine.arguments.dropFirst())
guard args.count >= 3, args.count % 2 == 1, let maxEdge = Double(args[0]), maxEdge > 0 else {
  fail("Usage: swift resize-photos.swift <max long edge> <input> <output.png> [<input> <output.png> ...]")
}

for index in stride(from: 1, to: args.count, by: 2) {
  let input = URL(fileURLWithPath: args[index])
  let output = URL(fileURLWithPath: args[index + 1])
  guard let source = CGImageSourceCreateWithURL(input as CFURL, nil),
        let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
        let width = properties[kCGImagePropertyPixelWidth] as? Int,
        let height = properties[kCGImagePropertyPixelHeight] as? Int else {
    fail("Cannot read \(input.lastPathComponent).")
  }
  // A full-size thumbnail is the whole photograph with its stored orientation (EXIF or HEIF rotation) applied.
  guard let upright = CGImageSourceCreateThumbnailAtIndex(source, 0, [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceThumbnailMaxPixelSize: max(width, height),
  ] as CFDictionary) else {
    fail("Cannot decode \(input.lastPathComponent).")
  }

  // Resample in the photograph's own colour space (Display P3 for iPhone photos) and keep it in the output.
  let space = upright.colorSpace.flatMap { $0.model == .rgb ? $0 : nil } ?? CGColorSpace(name: CGColorSpace.sRGB)!
  let scale = min(1, maxEdge / Double(max(upright.width, upright.height)))
  let size = CGSize(width: (Double(upright.width) * scale).rounded(), height: (Double(upright.height) * scale).rounded())
  var image = CIImage(cgImage: upright)
  if scale < 1 {
    // Clamping first keeps the filter from blending transparent pixels into the edges.
    image = image.clampedToExtent().applyingFilter("CILanczosScaleTransform", parameters: [
      kCIInputScaleKey: scale,
      kCIInputAspectRatioKey: 1,
    ])
  }
  let context = CIContext(options: [.workingColorSpace: space, .cacheIntermediates: false])
  guard let rendered = context.createCGImage(image, from: CGRect(origin: .zero, size: size), format: .RGBA8, colorSpace: space),
        let destination = CGImageDestinationCreateWithURL(output as CFURL, UTType.png.identifier as CFString, 1, nil) else {
    fail("Cannot resize \(input.lastPathComponent).")
  }
  CGImageDestinationAddImage(destination, rendered, nil)
  guard CGImageDestinationFinalize(destination) else {
    fail("Cannot write \(output.lastPathComponent).")
  }
}

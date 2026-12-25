import Vision
import CoreImage
import AppKit
let a = CommandLine.arguments
let url = URL(fileURLWithPath: a[1]), image = CIImage(contentsOf: url)!
let handler = VNImageRequestHandler(ciImage: image), ask = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([ask])
guard let found = ask.results?.first else { print("nothing found"); exit(1) }
print("instances", found.allInstances.count)
let context = CIContext()
for i in found.allInstances {
  let mask = CIImage(cvPixelBuffer: try found.generateScaledMaskForImage(forInstances: [i], from: handler))
  try context.writePNGRepresentation(of: mask, to: URL(fileURLWithPath: "\(a[2])-\(i).png"), format: .L8, colorSpace: CGColorSpaceCreateDeviceGray())
}

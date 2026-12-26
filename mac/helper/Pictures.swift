// Two pictures: an icon for the Shortcuts page, and the cover of the song that plays.
import AppKit

enum Pictures {
    private static func canvas(_ width: Int, _ height: Int) -> CGContext? {
        CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    }

    /// A picture file (PNG, ICNS, JPEG, WebP), or the icon of anything else.
    static func image(at file: URL) -> NSImage? {
        ["png", "icns", "jpg", "jpeg", "webp"].contains(file.pathExtension.lowercased()) ? NSImage(contentsOf: file) : NSWorkspace.shared.icon(forFile: file.resolvingSymlinksInPath().path)   // Safari is a link: without its arrow
    }

    /// An icon as a PNG, cut to its visible edge: icons carry an empty border of different widths.
    static func icon(_ icon: NSImage, size: Int) -> Data? {
        let big = 512
        guard let context = canvas(big, big) else { return nil }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
        let scale = CGFloat(big) / max(icon.size.width, icon.size.height, 1)
        let width = icon.size.width * scale, height = icon.size.height * scale
        icon.draw(in: NSRect(x: (CGFloat(big) - width) / 2, y: (CGFloat(big) - height) / 2, width: width, height: height))
        NSGraphicsContext.restoreGraphicsState()
        guard let whole = context.makeImage(), let pixels = context.data else { return nil }

        // solid pixels only: a soft shadow does not count as the icon
        let bytes = pixels.assumingMemoryBound(to: UInt8.self), row = context.bytesPerRow
        var left = big, right = -1, top = big, bottom = -1
        for y in 0..<big {
            for x in 0..<big where bytes[y * row + x * 4 + 3] > 200 {
                left = min(left, x); right = max(right, x); top = min(top, y); bottom = max(bottom, y)
            }
        }
        guard right > left, bottom > top else { return nil }
        let side = max(right - left, bottom - top) + 1
        let square = CGRect(x: (left + right + 1 - side) / 2, y: (top + bottom + 1 - side) / 2, width: side, height: side)
        guard let cut = whole.cropping(to: square), let small = canvas(size, size) else { return nil }
        small.interpolationQuality = .high
        small.draw(cut, in: CGRect(x: 0, y: 0, width: size, height: size))
        return small.makeImage().flatMap { NSBitmapImageRep(cgImage: $0).representation(using: .png, properties: [:]) }
    }

    /// A cover as a square JPEG in a data address, small enough for a push (64 KB). Video stills lose their sides.
    static func cover(_ data: Data) -> String? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { return nil }
        let side = min(image.width, image.height)
        guard side > 0, let square = image.cropping(to: CGRect(x: (image.width - side) / 2, y: (image.height - side) / 2, width: side, height: side)) else { return nil }
        for (size, quality) in [(600, 0.8), (520, 0.75), (440, 0.7), (360, 0.65), (240, 0.6)] {
            let size = min(size, side)
            guard let context = canvas(size, size) else { return nil }
            context.interpolationQuality = .high
            context.draw(square, in: CGRect(x: 0, y: 0, width: size, height: size))
            guard let small = context.makeImage(),
                  let jpeg = NSBitmapImageRep(cgImage: small).representation(using: .jpeg, properties: [.compressionFactor: quality]) else { return nil }
            if jpeg.count < 46_000 { return "data:image/jpeg;base64," + jpeg.base64EncodedString() }
        }
        return nil
    }
}

/// The real cover from Apple's song search. Off unless music.coverSearch names a country.
enum CoverSearch {
    private static func plain(_ text: String) -> String {
        let noise = #"\s*[\(\[][^\)\]]*(official|video|audio|lyric|visuali[sz]er|remaster|live|hd|4k|from)[^\)\]]*[\)\]]"#
        return text.replacingOccurrences(of: noise, with: "", options: [.regularExpression, .caseInsensitive])
            .folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil).filter { $0.isLetter || $0.isNumber }
    }

    static func link(title: String, artist: String, length: Double, country: String) -> String? {
        let wanted = plain(title), by = plain(artist.components(separatedBy: CharacterSet(charactersIn: ",&")).first ?? artist)
        guard !wanted.isEmpty, !by.isEmpty else { return nil }
        var address = URLComponents(string: "https://itunes.apple.com/search")!
        address.queryItems = [("term", "\(title) \(artist)"), ("entity", "song"), ("limit", "15"), ("country", country)].map { URLQueryItem(name: $0.0, value: $0.1) }
        guard let url = address.url, let data = Agent.load(URLRequest(url: url), .shared, seconds: 10),
              let answer = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let songs = answer["results"] as? [[String: Any]] else { return nil }
        // the title has to fit, and then the artist or the length: a title alone finds covers of covers
        let best = songs.compactMap { song -> (points: Int, link: String)? in
            guard let link = song["artworkUrl100"] as? String else { return nil }
            let name = plain(song["trackName"] as? String ?? ""), singer = plain(song["artistName"] as? String ?? "")
            guard !name.isEmpty, name == wanted || name.hasPrefix(wanted) || wanted.hasPrefix(name) else { return nil }
            var points = name == wanted ? 2 : 1
            if !singer.isEmpty, singer.contains(by) || by.contains(singer) { points += 3 }
            if length > 0, let ms = song["trackTimeMillis"] as? Double, abs(ms - length) < 4000 { points += 2 }
            return points >= 3 ? (points, link) : nil
        }.max { $0.points < $1.points }
        return best?.link.replacingOccurrences(of: "100x100bb", with: "600x600bb")
    }
}

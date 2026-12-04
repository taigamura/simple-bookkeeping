import Foundation
import WidgetKit

// App Group container shared with the WidgetKit extension (ADR-0008).
//
//   widget-snapshot.json   written by JS (ai/widgetSnapshot.ts) after every save and on
//                          foreground; read by plugins/widgets/SuitoWidgetData.swift
//
// The Siri snapshot / inbox live here too (SuitoSiriStore). The group id must match
// plugins/withSuitoWidgets.js APP_GROUP (its jest test checks every Swift source).

public enum SuitoAppGroup {
  public static let identifier = "group.com.taigamura.kaji"
  public static let widgetSnapshotFileName = "widget-snapshot.json"

  /// nil when the App Group entitlement is missing (unsigned simulator build, old profile).
  public static var containerURL: URL? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: identifier)
  }

  /// Atomic write of the JSON JS built. Rejects text that isn't a JSON object.
  public static func writeWidgetSnapshot(json: String) throws {
    let data = Data(json.utf8)
    guard (try JSONSerialization.jsonObject(with: data)) is [String: Any] else {
      throw CocoaError(.coderReadCorrupt)
    }
    guard let dir = containerURL else { throw CocoaError(.fileNoSuchFile) }
    try data.write(to: dir.appendingPathComponent(widgetSnapshotFileName), options: .atomic)
  }

  public static func reloadWidgets() {
    WidgetCenter.shared.reloadAllTimelines()
  }

  // MARK: quick add (the "＋ Expense" control, plugins/widgets/shared/SuitoQuickAddIntent.swift)

  public static let quickAddRequestedAtKey = "suito.quickAddRequestedAt"
  /// A request older than this is stale (the app was opened some other way later).
  public static let quickAddWindow: TimeInterval = 120

  /// True once per control tap made within the window; clears the request either way.
  public static func consumeQuickAdd(now: Date = Date()) -> Bool {
    guard let defaults = UserDefaults(suiteName: identifier) else { return false }
    let at = defaults.double(forKey: quickAddRequestedAtKey)
    guard at > 0 else { return false }
    defaults.removeObject(forKey: quickAddRequestedAtKey)
    let age = now.timeIntervalSince1970 - at
    return age >= -5 && age <= quickAddWindow
  }
}

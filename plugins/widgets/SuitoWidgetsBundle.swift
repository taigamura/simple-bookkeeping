import SwiftUI
import WidgetKit

// Entry point of the SuitoWidgets extension (com.taigamura.kaji.quick-entry, ADR-0008). Read-only:
// every widget renders the JS-written App Group snapshot (SuitoWidgetData.swift).

@main
struct SuitoWidgetsBundle: WidgetBundle {
  var body: some Widget {
    SuitoTicketWidget()
    SuitoLockWidget()
    SuitoWeekWidget()
    SuitoQuickAddControl()
  }
}

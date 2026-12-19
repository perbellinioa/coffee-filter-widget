# Coffee Filter Widget

An Android Home screen widget for the Claude app that tracks the water filter of a coffee machine. The filter lasts 70 L.

- **+** logs 1 L each time the tank is filled.
- **Undo** reverses the last tap, including a filter reset.
- **New filter** sets the count back to 70 L.
- Green while the filter is good, orange from 50 L used ("Change soon"), red at 70 L ("Change filter").
- Larger sizes also show liters used, when the filter went in, liters per day, and roughly how many days are left.

## Files

- `widget.js`: the widget code (runs in the Claude app's widget host).
- `widget.json`: name, prompt, look and update settings.
- `look.json`: the design notes.

## Install

Open the widget's artifact in the newest Claude app on an Android phone (Android 12 or later) and tap **Add to home screen**.

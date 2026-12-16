//! The code half of Code Scroll. The minimap itself is the editor panel page in `web/`; this component only does what
//! a sandboxed page cannot:
//!
//! - reads the settings and hands them to the page (it asks with `{"type":"hello"}` when it loads), and again to
//!   every panel when they change;
//! - sets the `visible` and `width` context keys that the panels' `when` clauses test: the manifest fixes a panel's
//!   width, so each width is a panel of its own;
//! - runs the commands to show or hide the minimap and to open its settings, also when the page asks;
//! - moves the caret where the map was clicked: the page can scroll the editor but not place its caret;
//! - relays the code preview from the panel to its overlay: pages talk to the code, not to each other.

use openidea_plugin::views::{View, ViewEvent, Viewport, Views};
use openidea_plugin::{Context, Error, Event, EventKind, Invocation, Plugin, Position, Range, host, register_plugin};

/// The overlay showing the code preview.
pub const PREVIEW: &str = "preview";
/// Every panel of the manifest, one per width.
pub const PANELS: [&str; 6] = ["map-60", "map-80", "map", "map-140", "map-180", "map-220"];
/// The widths the panels have, in the order of [`PANELS`].
const WIDTHS: [u32; 6] = [60, 80, 110, 140, 180, 220];
const DEFAULT_WIDTH: u32 = 110;

/// The keys of `settings.schema.json`, all handed to the page, which checks and clamps them.
pub const SETTINGS: [&str; 45] = [
    "enabled", "width", "scaleMode", "pixelsPerLine", "visualRows", "renderStyle", "syntaxColors", "textIntensity",
    "maxLines", "excludedExtensions", "clickTiming", "showQuickHide", "showErrors", "showWarnings", "showWeakWarnings",
    "fullLineDiagnostics", "showVcs", "showSelection", "showSelectionOccurrences", "showMarkers", "markerWords",
    "markerRegex", "showMethods", "methodNames", "methodAnnotations", "labelFontSize", "customColors",
    "viewportColor", "viewportBorderColor", "selectionColor", "caretLineColor", "markerLabelColor",
    "declarationLabelColor", "viewportOpacity", "viewportBorderOpacity", "viewportBorderWidth", "debounceMs",
    "moveCaret", "caretAtPointerColumn", "showPreview", "previewLines", "previewWidth", "hoverDelayMs",
    // Not settings: the session's Show or Hide Minimap state, so the page can say so in its menu, and the IDE's
    // language, for the text the page builds itself.
    "hidden", "locale",
];

/// Storage key of the session toggle; it survives restarts like the IDE's own View toggles.
const HIDDEN: &str = "hidden";
/// The IDE's UI language, sent with the settings.
const LOCALE: &str = "locale";

/// The panel width for a `width` setting value; an unknown one gets the default.
pub fn width_of(value: Option<&str>) -> u32 {
    value
        .and_then(|v| v.trim().parse::<u32>().ok())
        .filter(|w| WIDTHS.contains(w))
        .unwrap_or(DEFAULT_WIDTH)
}

fn hidden() -> bool {
    matches!(host::storage::get(HIDDEN), Ok(Some(v)) if v == "true")
}

/// The settings as one JSON object of their stored values. Unset keys are left out; the page uses its defaults.
pub fn settings_json() -> String {
    let mut out = String::from("{");
    for key in SETTINGS {
        let value = match key {
            HIDDEN => Some(hidden().to_string()),
            LOCALE => serde_json::to_string(&host::locale()).ok(),
            _ => host::setting(key),
        };
        let Some(value) = value else { continue };
        // A stored value is JSON already; anything that is not is dropped rather than breaking the message.
        if serde_json::from_str::<serde_json::Value>(&value).is_err() {
            continue;
        }
        if out.len() > 1 {
            out.push(',');
        }
        out.push_str(&serde_json::to_string(key).unwrap_or_default());
        out.push(':');
        out.push_str(&value);
    }
    out.push('}');
    format!("{{\"type\":\"settings\",\"values\":{out}}}")
}

/// Sets the context keys of the panels' `when` clauses from the settings and the session toggle.
pub fn publish_context() {
    let enabled = host::setting_bool("enabled").unwrap_or(true);
    let _ = host::set_context("visible", enabled && !hidden());
    let _ = host::set_context("width", f64::from(width_of(host::setting_string("width").as_deref())));
    let _ = host::set_context(PREVIEW, host::setting_bool("showPreview").unwrap_or(true));
}

/// Sends the settings to every panel; a panel that is not shown has no frame, and the message goes nowhere.
fn broadcast() {
    let message = settings_json();
    for panel in PANELS {
        let _ = host::post_view_message(panel, &message);
    }
}

/**
 * Places the caret (or, with an anchor, a selection) in the editor of the clicked map. The IDE hands the code the
 * window's active editor; when it shows another file (the map of a split's other side was clicked), nothing happens.
 */
fn place_caret(message: &serde_json::Value, ctx: &Invocation) -> Result<(), Error> {
    let number = |key: &str| message.get(key).and_then(serde_json::Value::as_u64).map(|v| v.min(u64::from(u32::MAX)) as u32);
    let (Some(path), Some(line), Some(column)) = (message.get("path").and_then(|p| p.as_str()), number("line"), number("column"))
    else {
        return Err(Error::Invalid("caret needs path, line and column".into()));
    };
    let Some(editor) = ctx.editor() else { return Ok(()) };
    if editor.path() != path {
        return Ok(());
    }
    let head = Position::new(line, column);
    let anchor = match (number("anchorLine"), number("anchorColumn")) {
        (Some(l), Some(c)) => Position::new(l, c),
        _ => head,
    };
    let range = if anchor <= head { Range::new(anchor, head) } else { Range::new(head, anchor) };
    editor.set_selections(&[range])
}

fn toggle() -> Result<(), Error> {
    host::storage::set(HIDDEN, if hidden() { "false" } else { "true" })?;
    publish_context();
    broadcast();
    Ok(())
}

#[derive(Default)]
pub struct CodeScroll;

impl Plugin for CodeScroll {
    fn activate(&mut self, _ctx: &Context) -> Result<(), Error> {
        // Without the subscription the settings still reach a page when it loads, just not live.
        let _ = host::subscribe(EventKind::SettingsChanged);
        publish_context();
        Ok(())
    }

    fn run_command(&mut self, id: &str, _ctx: &Invocation, _arg: Option<&str>) -> Result<Option<String>, Error> {
        match id {
            "toggle" => toggle().map(|_| None),
            "settings" => host::open_settings(None).map(|_| None),
            _ => Err(Error::NotFound(format!("command {id}"))),
        }
    }

    fn handle_events(&mut self, events: &[Event], _ctx: &Invocation) {
        if events.iter().any(|e| matches!(e, Event::Other { kind, .. } if kind == "settings-changed")) {
            publish_context();
            broadcast();
        }
    }
}

impl Views for CodeScroll {
    fn render(&mut self, _view: &str, _viewport: Option<Viewport>, _ctx: &Invocation) -> Result<View, Error> {
        Ok(View::message("Code Scroll draws its minimap in the editor panel."))
    }

    fn handle(&mut self, view: &str, event: ViewEvent, ctx: &Invocation) -> Result<(), Error> {
        let ViewEvent::Message(text) = event else { return Ok(()) };
        let message = serde_json::from_str::<serde_json::Value>(&text).unwrap_or_default();
        let kind = message.get("type").and_then(|t| t.as_str()).map(str::to_owned);
        match kind.as_deref() {
            Some("caret") => place_caret(&message, ctx),
            // Verbatim: the overlay draws what the panel measured and coloured.
            Some("preview") => host::post_view_message(PREVIEW, &text),
            Some("hello") => {
                // The page loads after the panel is shown, so the keys are set by now; publish them anyway in case
                // the instance was reclaimed and the IDE restarted the panel before an activation event.
                publish_context();
                host::post_view_message(view, &settings_json())
            }
            Some("toggle") => toggle(),
            Some("settings") => host::open_settings(None),
            _ => Ok(()),
        }
    }
}

register_plugin!(CodeScroll, views);

#[cfg(test)]
mod tests {
    use super::*;
    use openidea_plugin::ContextValue;
    use openidea_plugin::mock::MockHost;

    fn context(host: &MockHost, key: &str) -> Option<ContextValue> {
        host.context_keys().get(key).cloned()
    }

    #[test]
    fn width_values_map_to_panels() {
        assert_eq!(width_of(Some("60")), 60);
        assert_eq!(width_of(Some(" 220 ")), 220);
        assert_eq!(width_of(Some("100")), DEFAULT_WIDTH);
        assert_eq!(width_of(Some("wide")), DEFAULT_WIDTH);
        assert_eq!(width_of(None), DEFAULT_WIDTH);
        assert_eq!(PANELS.len(), WIDTHS.len());
    }

    #[test]
    fn activation_sets_the_panel_keys() {
        let host = MockHost::install();
        host.set_setting("width", "\"180\"");
        CodeScroll.activate(&host.context("oh-just-another.code-scroll")).unwrap();
        assert_eq!(context(&host, "visible"), Some(ContextValue::Flag(true)));
        assert_eq!(context(&host, "width"), Some(ContextValue::Number(180.0)));
        assert!(host.subscriptions().contains(&EventKind::SettingsChanged));
    }

    #[test]
    fn disabled_setting_hides_the_panels() {
        let host = MockHost::install();
        host.set_setting("enabled", "false");
        CodeScroll.activate(&host.context("oh-just-another.code-scroll")).unwrap();
        assert_eq!(context(&host, "visible"), Some(ContextValue::Flag(false)));
    }

    #[test]
    fn hello_gets_the_settings_on_its_own_panel() {
        let host = MockHost::install();
        host.set_setting("pixelsPerLine", "4");
        host.set_setting("markerWords", "\"TODO,HACK\"");
        CodeScroll.handle("map-140", ViewEvent::Message("{\"type\":\"hello\"}".into()), &host.invocation()).unwrap();
        let messages = host.view_messages();
        assert_eq!(messages.len(), 1);
        assert_eq!(messages[0].0, "map-140");
        let message: serde_json::Value = serde_json::from_str(&messages[0].1).unwrap();
        assert_eq!(message["type"], "settings");
        assert_eq!(message["values"]["pixelsPerLine"], 4);
        assert_eq!(message["values"]["markerWords"], "TODO,HACK");
        assert_eq!(message["values"]["hidden"], false);
        assert_eq!(message["values"]["locale"], "en");
    }

    #[test]
    fn the_page_gets_the_ide_language() {
        let host = MockHost::install();
        host.set_locale("zh-CN");
        CodeScroll.handle("map", ViewEvent::Message("{\"type\":\"hello\"}".into()), &host.invocation()).unwrap();
        let message: serde_json::Value = serde_json::from_str(&host.view_messages()[0].1).unwrap();
        assert_eq!(message["values"]["locale"], "zh-CN");
    }

    #[test]
    fn toggle_hides_and_shows_every_panel() {
        let host = MockHost::install();
        CodeScroll.run_command("toggle", &host.invocation(), None).unwrap();
        assert_eq!(context(&host, "visible"), Some(ContextValue::Flag(false)));
        assert_eq!(host.storage().get(HIDDEN).map(String::as_str), Some("true"));
        assert_eq!(host.view_messages().len(), PANELS.len());
        CodeScroll.handle("map", ViewEvent::Message("{\"type\":\"toggle\"}".into()), &host.invocation()).unwrap();
        assert_eq!(context(&host, "visible"), Some(ContextValue::Flag(true)));
    }

    #[test]
    fn settings_changes_reach_every_panel() {
        let host = MockHost::install();
        host.set_setting("width", "\"60\"");
        let event = Event::Other { kind: "settings-changed".into(), data: "[\"width\"]".into() };
        CodeScroll.handle_events(&[event], &host.invocation());
        assert_eq!(context(&host, "width"), Some(ContextValue::Number(60.0)));
        let panels: Vec<String> = host.view_messages().into_iter().map(|(view, _)| view).collect();
        assert_eq!(panels, PANELS.map(String::from).to_vec());
    }

    #[test]
    fn the_page_can_open_the_settings() {
        let host = MockHost::install();
        CodeScroll.handle("map", ViewEvent::Message("{\"type\":\"settings\"}".into()), &host.invocation()).unwrap();
        assert_eq!(host.opened_settings(), vec![None]);
        // Unknown or malformed messages are ignored.
        CodeScroll.handle("map", ViewEvent::Message("not json".into()), &host.invocation()).unwrap();
        assert!(host.view_messages().is_empty());
    }

    #[test]
    fn a_click_places_the_caret_in_the_same_file_only() {
        let host = MockHost::install();
        host.open_editor("/p/a.kt", "kotlin", "one\ntwo\nthree", &[(0, 0, 0, 0)]);
        let caret = |text: &str| CodeScroll.handle("map", ViewEvent::Message(text.into()), &host.invocation());
        caret(r#"{"type":"caret","path":"/p/a.kt","line":2,"column":1}"#).unwrap();
        let selections = host.invocation().editor().unwrap().selections().unwrap();
        assert_eq!(selections, vec![Range::new(Position::new(2, 1), Position::new(2, 1))]);
        // Shift-click extends from the anchor, whichever way.
        caret(r#"{"type":"caret","path":"/p/a.kt","line":0,"column":0,"anchorLine":1,"anchorColumn":2}"#).unwrap();
        let selections = host.invocation().editor().unwrap().selections().unwrap();
        assert_eq!(selections, vec![Range::new(Position::new(0, 0), Position::new(1, 2))]);
        // The map of another file: the active editor is left alone.
        caret(r#"{"type":"caret","path":"/p/other.kt","line":1,"column":0}"#).unwrap();
        assert_eq!(host.invocation().editor().unwrap().selections().unwrap(), selections);
        assert!(caret(r#"{"type":"caret","path":"/p/a.kt"}"#).is_err());
    }

    #[test]
    fn the_preview_goes_to_the_overlay_as_it_is() {
        let host = MockHost::install();
        let text = r#"{"type":"preview","show":false}"#;
        CodeScroll.handle("map", ViewEvent::Message(text.into()), &host.invocation()).unwrap();
        assert_eq!(host.view_messages(), vec![(PREVIEW.to_string(), text.to_string())]);
        host.set_setting("showPreview", "false");
        publish_context();
        assert_eq!(context(&host, PREVIEW), Some(ContextValue::Flag(false)));
    }

    #[test]
    fn schema_and_settings_list_agree() {
        let schema: serde_json::Value = serde_json::from_str(include_str!("../settings.schema.json")).unwrap();
        let keys: Vec<&str> = schema["properties"].as_object().unwrap().keys().map(String::as_str).collect();
        let mut listed: Vec<&str> = SETTINGS.iter().copied().filter(|k| *k != HIDDEN && *k != LOCALE).collect();
        let mut sorted = keys.clone();
        sorted.sort_unstable();
        listed.sort_unstable();
        assert_eq!(listed, sorted);
    }
}

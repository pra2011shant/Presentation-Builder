# Presentation Builder

An interactive, PowerPoint-style **16:9 Presentation Builder** built with **ASP.NET Core 8.0 MVC**, **SQL Server (Stored Procedures)**, **DocumentFormat.OpenXml**, and **QuestPDF**.

## Features

### 1. Clean 4-Part Layout
- **Top Toolbar (Ribbon):** Essential actions—`Add Text`, `Add Image`, `Add Video`, `Background Color`, `Slide Transition`, `Undo/Redo`, `Export / Save`, and `Present` (Full Screen).
- **Left Sidebar (Slide Thumbnails):** Live 16:9 slide previews with `+` to add slides, delete button on hover, and drag-and-drop slide reordering.
- **Center Stage (Main Canvas):** Responsive 16:9 white board (`960×540` virtual canvas) with mouse drag, 8-point resize, top rotation handle, and smart alignment guides.
- **Right Panel (Context Properties):** Automatically appears only when an element is selected—font family, size, bold/italic, alignment, colors, opacity, corner radius, shadow, rotation, video playback mode, and animation.

### 2. Core Capabilities
- **Rich Text Editing:** Click-to-type directly on text elements with typography, alignment, and color controls.
- **Media Upload:** Drag-and-drop images or videos from your computer directly onto the canvas (or insert via URL / YouTube), with `Click to Play` or `Auto-Play` video options.
- **Smart Alignment Guides:** Magnetic red/blue alignment guide lines for canvas center and element-to-element alignment.
- **Transitions & Full-Screen Mode:** `Fade`, `Slide`, `Zoom`, or `None` slide transitions + per-element entrance animations.
- **Export & Save:** Save/re-open full decks as `.json`, or download `.pdf` and `.pptx` files.

## Database Setup

1. Run [Database/PresentationBuilder.sql](PresentationBuilder/Database/PresentationBuilder.sql) in SQL Server (e.g., `.\SQLEXPRESS`):
   ```powershell
   sqlcmd -S ".\SQLEXPRESS" -E -i "PresentationBuilder\Database\PresentationBuilder.sql" -f 65001
   ```
2. Update `ConnectionStrings:DefaultConnection` in `PresentationBuilder/appsettings.json` if using a different SQL Server instance.
3. Run the application:
   ```powershell
   dotnet run --project PresentationBuilder/PresentationBuilder.csproj
   ```

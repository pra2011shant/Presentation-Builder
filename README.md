# Presentation Builder

A modern, web-based **16:9 PowerPoint-style Presentation Builder** built with **ASP.NET Core 8.0 MVC**, **SQL Server (Stored Procedures + JSON)**, **DocumentFormat.OpenXml**, and **QuestPDF**.

Create decks from a central **Dashboard**, design slides inside a clean **4-Part Slide Studio**, present them in a dedicated **Web Presentation Player**, and export directly to **`.pptx`**, **`.pdf`**, or **`.json`**.

---

## Key Features

### Authentication, Roles & Admin Dashboard
- **Login Page (`/Account/Login`):** Cookie-based authentication with `Admin` and `User` roles backed by `dbo.Users` (`sp_AuthenticateUser`).
  - Demo Admin: `admin` / `Admin@123`
  - Demo User: `user` / `User@123`
- **Role-Based Deletion:**
  - **User** deletes perform a **Temporary Delete (Soft Delete)** (`IsDeleted = 1`) — hidden from the User UI, preserved in SQL Server.
  - **Admin Dashboard (`/Admin`):** Admin sees all active and temporarily deleted presentations/slides, and can **Restore** or **Permanently Delete** items.
- **Database-Only Audit Columns:** Every table (`Users`, `Presentations`, `Slides`, `SlideElements`, `AppMenus`, `EditorOptions`) tracks `IpAddress`, `IsDeleted`, `Remark`, `LastUpdate`, and `DeletedBy` in SQL Server via Stored Procedures.

### Master Navigation & Workspace
- **Master Top Navigation Bar:** Unified header across the entire app linking **Dashboard**, **Slide Studio**, **Play Web View**, and **+ New Presentation**.
- **Workspace Dashboard (`/`):**
  - Live KPI cards (Total Presentations, Total Slides, Slide Elements, Latest Presentation).
  - Real-time search filter & 1-click **Create Presentation** / **Import JSON**.
  - Presentation cards with **live 16:9 miniature previews** of Slide 1 and quick actions (**Play**, **Edit**, **PPTX**, **PDF**, **Delete**).
- **Web Presentation Player (`/Home/Watch/{id}`):**
  - Published web-theater view with presentation switcher, **Auto-Play (5s)** mode, **Fullscreen**, **Share Link**, slide progress bar, clickable slide pills, and keyboard navigation (`ArrowLeft`, `ArrowRight`, `Space`).

### 4-Part Slide Studio (`/Home/Editor/{id}`)
1. **Top Toolbar (Ribbon):** Essential actions only — `Add Text`, `Add Image`, `Add Video`, `Background Color`, `Slide Transition` (`Fade`, `Slide`, `Zoom`, `None`), `Undo/Redo`, `Export` (`.json`, `.pdf`, `.pptx`), `Web View`, and `Present`.
2. **Left Sidebar (Slide Thumbnails):** Live 16:9 miniature slide previews, `+` to add slides, hover delete button, and drag-and-drop slide reordering.
3. **Center Stage (Main 16:9 Canvas):** Virtual `960×540` 16:9 whiteboard with click-to-type text editing, mouse drag, 8-point resize handles, top rotate handle, **smart alignment guides** (red center & blue element-alignment lines), and direct file drag-and-drop from your computer.
4. **Right Panel (Context Properties):** Hidden by default; appears automatically when an element is selected (font family, size, bold/italic, alignment, text/fill color, opacity, corner radius, shadow, rotation, video `Click to Play` / `Auto-Play`, layer ordering, and entrance animation).

---

## Database Design (SQL Server)

The database script is located at [`PresentationBuilder/Database/PresentationBuilder.sql`](PresentationBuilder/Database/PresentationBuilder.sql).  
All data access from ASP.NET Core uses parameterized **Stored Procedures** via `Microsoft.Data.SqlClient`.

### Entity-Relationship Diagram

```mermaid
erDiagram
    Presentations ||--o{ Slides : "contains (ON DELETE CASCADE)"
    Slides ||--o{ SlideElements : "contains (ON DELETE CASCADE)"

    Presentations {
        int PresentationId PK "IDENTITY(1,1)"
        nvarchar Title "NOT NULL (200)"
        nvarchar Description "NULL (500)"
        datetime2 CreatedAt "DEFAULT SYSUTCDATETIME()"
        datetime2 UpdatedAt "DEFAULT SYSUTCDATETIME()"
    }

    Slides {
        int SlideId PK "IDENTITY(1,1)"
        int PresentationId FK "NOT NULL -> Presentations"
        int SlideOrder "NOT NULL CHECK (>= 1)"
        nvarchar Title "NULL (200)"
        nvarchar BackgroundColor "DEFAULT '#ffffff'"
        nvarchar TransitionType "CHECK (none|fade|slide|zoom)"
        datetime2 CreatedAt "DEFAULT SYSUTCDATETIME()"
        datetime2 UpdatedAt "DEFAULT SYSUTCDATETIME()"
    }

    SlideElements {
        int ElementId PK "IDENTITY(1,1)"
        int SlideId FK "NOT NULL -> Slides"
        nvarchar ElementType "CHECK (text|image|video)"
        nvarchar Content "NVARCHAR(MAX) NULL"
        float PosX "Virtual 960x540 X"
        float PosY "Virtual 960x540 Y"
        float Width "CHECK (> 0)"
        float Height "CHECK (> 0)"
        int ZIndex "Layer order"
        nvarchar StyleJson "CHECK (ISJSON = 1)"
        datetime2 CreatedAt "DEFAULT SYSUTCDATETIME()"
        datetime2 UpdatedAt "DEFAULT SYSUTCDATETIME()"
    }
```

### Tables, Constraints & Indexes

| Table | Purpose | Key Constraints & Indexes |
| :--- | :--- | :--- |
| `dbo.Presentations` | Stores presentation metadata and timestamps | `PK_Presentations` on `PresentationId` |
| `dbo.Slides` | Stores ordered slides, background colors, and transition types | `PK_Slides`, `FK_Slides_Presentations (CASCADE)`, `IX_Slides_PresentationOrder`, `CK_Slides_TransitionType`, `CK_Slides_SlideOrder` |
| `dbo.SlideElements` | Stores positioned elements (`text`, `image`, `video`) on a `960×540` virtual canvas and their styling as JSON | `PK_SlideElements`, `FK_SlideElements_Slides (CASCADE)`, `IX_SlideElements_SlideZIndex`, `CK_SlideElements_ElementType`, `CK_SlideElements_Dimensions`, `CK_SlideElements_StyleJson` |
| `dbo.AppMenus` | Stores Master Page navigation menu items dynamically (no hardcoded menus) | `PK_AppMenus`, `UQ_AppMenus_MenuKey` |
| `dbo.EditorOptions` | Stores UI dropdown & editor options (fonts, transitions, shadows, animations, playback) | `PK_EditorOptions`, `IX_EditorOptions_Category` |

### `StyleJson` Structure

Each row in `dbo.SlideElements` stores typography, visual effects, playback, and rotation cleanly in `StyleJson`:

```json
{
  "fontFamily": "Inter, Segoe UI, sans-serif",
  "fontSize": 28,
  "fontWeight": "600",
  "fontStyle": "normal",
  "textAlign": "left",
  "color": "#0f172a",
  "backgroundColor": "transparent",
  "borderRadius": 8,
  "opacity": 1,
  "shadow": "none",
  "animation": "fadeIn",
  "objectFit": "cover",
  "videoPlayMode": "click",
  "rotation": 0
}
```

### Stored Procedures Reference

| Stored Procedure | Parameters | Description |
| :--- | :--- | :--- |
| `dbo.sp_GetAllPresentations` | — | Returns all presentations with `SlideCount`, `ElementCount`, `FirstSlideBgColor`, plus Slide 1 elements for Dashboard previews |
| `dbo.sp_GetPresentationById` | `@PresentationId` | Returns 3 result sets: Presentation, ordered Slides, and ordered SlideElements |
| `dbo.sp_CreatePresentation` | `@Title`, `@Description` | Creates a presentation with a starter Title Slide and default text elements |
| `dbo.sp_UpdatePresentationTitle` | `@PresentationId`, `@Title` | Updates presentation title and `UpdatedAt` |
| `dbo.sp_DeletePresentation` | `@PresentationId` | Deletes presentation (cascades slides & elements) |
| `dbo.sp_AddSlide` | `@PresentationId`, `@Title`, `@BackgroundColor` | Appends a new slide at the next `SlideOrder` |
| `dbo.sp_UpdateSlide` | `@SlideId`, `@Title`, `@BackgroundColor`, `@TransitionType` | Updates slide background, title, and transition effect |
| `dbo.sp_DeleteSlide` | `@SlideId` | Deletes a slide and re-sequences remaining `SlideOrder` values |
| `dbo.sp_DuplicateSlide` | `@SlideId` | Clones a slide and all of its elements immediately after the source slide |
| `dbo.sp_ReorderSlides` | `@PresentationId`, `@SlideOrderJson` | Updates `SlideOrder` atomically using `OPENJSON` |
| `dbo.sp_AddSlideElement` | `@SlideId`, `@ElementType`, `@Content`, `@PosX`, `@PosY`, `@Width`, `@Height`, `@ZIndex`, `@StyleJson` | Inserts a new element on a slide |
| `dbo.sp_UpdateSlideElement` | `@ElementId`, `@Content`, `@PosX`, `@PosY`, `@Width`, `@Height`, `@ZIndex`, `@StyleJson` | Updates element position, size, content, layer order, and styles |
| `dbo.sp_DeleteSlideElement` | `@ElementId` | Deletes an element from a slide |
| `dbo.sp_SaveSlideSnapshot` | `@SlideId`, `@BackgroundColor`, `@TransitionType`, `@ElementsJson` | Atomically syncs slide state & elements (used by Undo/Redo) |
| `dbo.sp_ImportPresentationJson` | `@PresentationJson` | Imports an exported `.json` presentation deck into SQL Server |
| `dbo.sp_GetAppMenus` | — | Returns active Master Navigation Menu items ordered by `DisplayOrder` |
| `dbo.sp_GetEditorConfig` | — | Returns active Editor dropdown/configuration options grouped by `Category` |

---

## REST API Endpoints

| Method | Route | Description |
| :--- | :--- | :--- |
| `GET` | `/api/presentations` | List all presentations with summary & Slide 1 preview |
| `GET` | `/api/presentations/{id}` | Get full presentation with slides and elements |
| `POST` | `/api/presentations` | Create a new presentation |
| `PUT` | `/api/presentations/{id}/title` | Rename presentation |
| `DELETE` | `/api/presentations/{id}` | Delete presentation |
| `POST` | `/api/presentations/{id}/slides` | Add a new slide |
| `PUT` | `/api/presentations/{id}/slides/reorder` | Reorder slides |
| `PUT` | `/api/slides/{slideId}` | Update slide background & transition |
| `DELETE` | `/api/slides/{slideId}` | Delete a slide |
| `POST` | `/api/slides/{slideId}/elements` | Add an element (`text`, `image`, `video`) |
| `PUT` | `/api/elements/{elementId}` | Update element coordinates, content, or style |
| `DELETE` | `/api/elements/{elementId}` | Delete an element |
| `PUT` | `/api/slides/{slideId}/snapshot` | Sync full slide snapshot (Undo/Redo) |
| `POST` | `/api/media/upload` | Upload local image or video to `wwwroot/uploads/` |
| `GET` | `/api/presentations/{id}/export/json` | Download full project as `.json` |
| `POST` | `/api/presentations/import` | Import a `.json` project into SQL Server |
| `GET` | `/api/presentations/{id}/export/pptx` | Download widescreen 16:9 `.pptx` via `DocumentFormat.OpenXml` |
| `GET` | `/api/presentations/{id}/export/pdf` | Download 16:9 `.pdf` via `QuestPDF` |

---

## Tech Stack & Project Structure

- **Backend:** ASP.NET Core 8.0 MVC & Web API
- **Database:** SQL Server (`Microsoft.Data.SqlClient` `7.1.2`, Stored Procedures + `OPENJSON`)
- **Export Engines:** `DocumentFormat.OpenXml` `3.5.1` (`.pptx`), `QuestPDF` `2026.9.2` (`.pdf`)
- **Frontend:** Bootstrap 5.1 + Vanilla ES6+ (`960×540` scaled 16:9 engine & Web Animations API)

```text
PresentationBuilder/
├── PresentationBuilder.slnx
├── README.md
└── PresentationBuilder/
    ├── Controllers/
    │   ├── AccountController.cs              # Admin / User Cookie Login & Logout
    │   ├── AdminController.cs                # Admin Dashboard, Restore & Permanent Delete
    │   ├── HomeController.cs                 # Dashboard, Editor, Watch routes
    │   └── Api/PresentationsController.cs    # REST API + Upload + JSON/PDF/PPTX Export
    ├── Database/
    │   └── PresentationBuilder.sql           # Schema, constraints, indexes, 17 SPs, seed data
    ├── Models/
    │   └── PresentationModels.cs             # DTOs & Request models
    ├── Services/
    │   ├── PresentationRepository.cs         # ADO.NET Stored Procedure repository
    │   └── PresentationExportService.cs      # PPTX & PDF generator
    ├── Views/
    │   ├── Shared/_Layout.cshtml             # Master Page Navigation Menu (Bootstrap 5)
    │   ├── Account/Login.cshtml              # Admin & User Sign-In Page
    │   ├── Admin/Index.cshtml                # Admin Control Center
    │   └── Home/
    │       ├── Index.cshtml                  # Dashboard
    │       ├── Editor.cshtml                 # 4-Part Slide Studio
    │       └── Watch.cshtml                  # Web Presentation Player
    ├── wwwroot/
    │   ├── lib/bootstrap/dist/               # Local Bootstrap 5.1 CSS & JS Bundle
    │   └── js/
    │       ├── slide-core.js                 # Shared 16:9 renderer, style parser & API helper
    │       ├── dashboard.js                  # Dashboard previews, search, import/delete
    │       ├── editor.js                     # Canvas drag, resize, rotate, smart guides, undo/redo
    │       └── watch.js                      # Web Player slideshow, auto-play & transitions
    ├── appsettings.json
    ├── Program.cs
    └── PresentationBuilder.csproj
```

---

## Setup & Run Instructions

### 1. Create the Database & Stored Procedures
Run [`PresentationBuilder/Database/PresentationBuilder.sql`](PresentationBuilder/Database/PresentationBuilder.sql) in SQL Server Management Studio (SSMS) or via `sqlcmd`:

```powershell
sqlcmd -S ".\SQLEXPRESS" -E -i "PresentationBuilder\Database\PresentationBuilder.sql" -f 65001
```

### 2. Configure Connection String
Update `ConnectionStrings:DefaultConnection` in `PresentationBuilder/appsettings.json` if your SQL Server instance name differs from `.\SQLEXPRESS`:

```json
"ConnectionStrings": {
  "DefaultConnection": "Server=.\\SQLEXPRESS;Database=PresentationBuilder;Trusted_Connection=True;TrustServerCertificate=True;"
}
```

### 3. Build & Run
Open `PresentationBuilder.slnx` in **Visual Studio** and press `F5` / `Ctrl+F5`, or run via CLI:

```powershell
dotnet restore
dotnet run --project PresentationBuilder/PresentationBuilder.csproj
```

Then open the app in your browser:
- **Dashboard:** `https://localhost:7012/`
- **Slide Studio:** `https://localhost:7012/Home/Editor/1`
- **Web Player:** `https://localhost:7012/Home/Watch/1`

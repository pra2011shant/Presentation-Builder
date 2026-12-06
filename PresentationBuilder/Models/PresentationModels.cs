namespace PresentationBuilder.Models;

public class AppMenuDto
{
    public int MenuId { get; set; }
    public string MenuKey { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string RoutePath { get; set; } = "/";
    public string IconName { get; set; } = "grid";
    public int DisplayOrder { get; set; }
    public bool IsPlayButton { get; set; }
}

public class EditorOptionDto
{
    public int OptionId { get; set; }
    public string Category { get; set; } = string.Empty;
    public string OptionValue { get; set; } = string.Empty;
    public string OptionLabel { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }
    public bool IsDefault { get; set; }
}

public class PresentationSummaryDto
{
    public int PresentationId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public int SlideCount { get; set; }
    public int ElementCount { get; set; }
    public string FirstSlideBgColor { get; set; } = "#ffffff";
    public List<SlideElementDto> PreviewElements { get; set; } = new();
}

public class PresentationDetailDto
{
    public int PresentationId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public List<SlideDto> Slides { get; set; } = new();
}

public class SlideDto
{
    public int SlideId { get; set; }
    public int PresentationId { get; set; }
    public int SlideOrder { get; set; }
    public string? Title { get; set; }
    public string BackgroundColor { get; set; } = "#ffffff";
    public string TransitionType { get; set; } = "fade";
    public List<SlideElementDto> Elements { get; set; } = new();
}

public class SlideElementDto
{
    public int ElementId { get; set; }
    public int SlideId { get; set; }
    public string ElementType { get; set; } = "text";
    public string? Content { get; set; }
    public double PosX { get; set; }
    public double PosY { get; set; }
    public double Width { get; set; }
    public double Height { get; set; }
    public int ZIndex { get; set; }
    public string? StyleJson { get; set; }
}

public class CreatePresentationRequest
{
    public string Title { get; set; } = "Untitled Presentation";
    public string? Description { get; set; }
}

public class UpdateTitleRequest
{
    public string Title { get; set; } = "Untitled Presentation";
}

public class AddSlideRequest
{
    public string? Title { get; set; }
    public string? BackgroundColor { get; set; } = "#ffffff";
}

public class UpdateSlideRequest
{
    public string? Title { get; set; }
    public string BackgroundColor { get; set; } = "#ffffff";
    public string TransitionType { get; set; } = "fade";
}

public class ReorderSlidesRequest
{
    public List<SlideOrderItem> Slides { get; set; } = new();
}

public class SlideOrderItem
{
    public int SlideId { get; set; }
    public int SlideOrder { get; set; }
}

public class SaveElementRequest
{
    public string ElementType { get; set; } = "text";
    public string? Content { get; set; }
    public double PosX { get; set; }
    public double PosY { get; set; }
    public double Width { get; set; }
    public double Height { get; set; }
    public int ZIndex { get; set; } = 1;
    public string? StyleJson { get; set; }
}

public class SaveSnapshotRequest
{
    public string BackgroundColor { get; set; } = "#ffffff";
    public string TransitionType { get; set; } = "fade";
    public List<SnapshotElementItem> Elements { get; set; } = new();
}

public class SnapshotElementItem
{
    public string ElementType { get; set; } = "text";
    public string? Content { get; set; }
    public double PosX { get; set; }
    public double PosY { get; set; }
    public double Width { get; set; }
    public double Height { get; set; }
    public int ZIndex { get; set; } = 1;
    public string? StyleJson { get; set; }
}

using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PresentationBuilder.Models;
using PresentationBuilder.Services;

namespace PresentationBuilder.Controllers.Api;

[Authorize]
[ApiController]
[Route("api")]
public class PresentationsController : ControllerBase
{
    private readonly PresentationRepository _repo;
    private readonly PresentationExportService _exportService;
    private readonly IWebHostEnvironment _env;

    private static readonly JsonSerializerOptions IndentedCamelJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true
    };

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg",
        ".mp4", ".webm", ".ogg", ".mov"
    };

    private static readonly HashSet<string> ValidElementTypes = new(StringComparer.Ordinal)
    {
        "text", "image", "video"
    };

    private static readonly HashSet<string> ValidTransitions = new(StringComparer.Ordinal)
    {
        "none", "fade", "slide", "zoom"
    };

    public PresentationsController(
        PresentationRepository repo,
        PresentationExportService exportService,
        IWebHostEnvironment env)
    {
        _repo = repo;
        _exportService = exportService;
        _env = env;
    }

    private string CurrentUsername => User.Identity?.Name ?? "User";
    private string ClientIp => AccountController.GetClientIp(HttpContext);
    private bool IsAdmin => User.IsInRole("Admin");

    [HttpGet("presentations")]
    public async Task<IActionResult> GetPresentations() =>
        Ok(await _repo.GetAllPresentationsAsync());

    [HttpGet("presentations/{id:int}")]
    public async Task<IActionResult> GetPresentation(int id)
    {
        var presentation = await _repo.GetPresentationByIdAsync(id, includeDeleted: IsAdmin);
        return presentation is null ? NotFound() : Ok(presentation);
    }

    [HttpPost("presentations")]
    public async Task<IActionResult> CreatePresentation([FromBody] CreatePresentationRequest req)
    {
        var title = string.IsNullOrWhiteSpace(req.Title) ? "Untitled Presentation" : req.Title.Trim();
        var id = await _repo.CreatePresentationAsync(title, req.Description, ClientIp, CurrentUsername);
        var created = await _repo.GetPresentationByIdAsync(id);
        return Ok(created);
    }

    [HttpPut("presentations/{id:int}/title")]
    public async Task<IActionResult> UpdateTitle(int id, [FromBody] UpdateTitleRequest req)
    {
        var title = string.IsNullOrWhiteSpace(req.Title) ? "Untitled Presentation" : req.Title.Trim();
        await _repo.UpdatePresentationTitleAsync(id, title, ClientIp, CurrentUsername);
        return Ok(new { presentationId = id, title });
    }

    [HttpDelete("presentations/{id:int}")]
    public async Task<IActionResult> DeletePresentation(int id, [FromQuery] bool permanent = false)
    {
        var hardDelete = permanent && IsAdmin;
        await _repo.DeletePresentationAsync(id, CurrentUsername, ClientIp, hardDelete);
        return NoContent();
    }

    [HttpPost("presentations/{id:int}/slides")]
    public async Task<IActionResult> AddSlide(int id, [FromBody] AddSlideRequest? req)
    {
        var slide = await _repo.AddSlideAsync(id, req?.Title, req?.BackgroundColor, ClientIp, CurrentUsername);
        return slide is null ? BadRequest() : Ok(slide);
    }

    [HttpPost("slides/{slideId:int}/duplicate")]
    public async Task<IActionResult> DuplicateSlide(int slideId)
    {
        var slide = await _repo.DuplicateSlideAsync(slideId, ClientIp, CurrentUsername);
        return slide is null ? NotFound() : Ok(slide);
    }

    [HttpPut("presentations/{id:int}/slides/reorder")]
    public async Task<IActionResult> ReorderSlides(int id, [FromBody] ReorderSlidesRequest req)
    {
        await _repo.ReorderSlidesAsync(id, req.Slides, ClientIp, CurrentUsername);
        return Ok(new { success = true });
    }

    [HttpPut("slides/{slideId:int}")]
    public async Task<IActionResult> UpdateSlide(int slideId, [FromBody] UpdateSlideRequest req)
    {
        var transition = ValidTransitions.Contains(req.TransitionType) ? req.TransitionType : "fade";
        var slide = await _repo.UpdateSlideAsync(slideId, req.Title, req.BackgroundColor, transition, ClientIp, CurrentUsername);
        return slide is null ? NotFound() : Ok(slide);
    }

    [HttpDelete("slides/{slideId:int}")]
    public async Task<IActionResult> DeleteSlide(int slideId, [FromQuery] bool permanent = false)
    {
        var hardDelete = permanent && IsAdmin;
        await _repo.DeleteSlideAsync(slideId, CurrentUsername, ClientIp, hardDelete);
        return NoContent();
    }

    [HttpPost("slides/{slideId:int}/elements")]
    public async Task<IActionResult> AddElement(int slideId, [FromBody] SaveElementRequest req)
    {
        if (!ValidElementTypes.Contains(req.ElementType))
        {
            return BadRequest(new { error = "Unsupported element type." });
        }
        var element = await _repo.AddSlideElementAsync(slideId, req, ClientIp, CurrentUsername);
        return element is null ? BadRequest() : Ok(element);
    }

    [HttpPut("elements/{elementId:int}")]
    public async Task<IActionResult> UpdateElement(int elementId, [FromBody] SaveElementRequest req)
    {
        var element = await _repo.UpdateSlideElementAsync(elementId, req, ClientIp, CurrentUsername);
        return element is null ? NotFound() : Ok(element);
    }

    [HttpDelete("elements/{elementId:int}")]
    public async Task<IActionResult> DeleteElement(int elementId, [FromQuery] bool permanent = false)
    {
        var hardDelete = permanent && IsAdmin;
        await _repo.DeleteSlideElementAsync(elementId, CurrentUsername, ClientIp, hardDelete);
        return NoContent();
    }

    [HttpPut("slides/{slideId:int}/snapshot")]
    public async Task<IActionResult> SaveSnapshot(int slideId, [FromBody] SaveSnapshotRequest req)
    {
        var elements = await _repo.SaveSlideSnapshotAsync(slideId, req, ClientIp, CurrentUsername);
        return Ok(elements);
    }

    [HttpPost("media/upload")]
    [RequestSizeLimit(50 * 1024 * 1024)]
    public async Task<IActionResult> UploadMedia(IFormFile file)
    {
        if (file is null || file.Length == 0)
        {
            return BadRequest(new { error = "No file selected." });
        }

        var ext = Path.GetExtension(file.FileName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedExtensions.Contains(ext))
        {
            return BadRequest(new { error = "Unsupported file format." });
        }

        var uploadsDir = Path.Combine(_env.WebRootPath, "uploads");
        Directory.CreateDirectory(uploadsDir);

        var fileName = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        var fullPath = Path.Combine(uploadsDir, fileName);

        await using (var stream = new FileStream(fullPath, FileMode.Create))
        {
            await file.CopyToAsync(stream);
        }

        return Ok(new { url = $"/uploads/{fileName}", fileName = file.FileName });
    }

    [HttpGet("presentations/{id:int}/export/json")]
    public async Task<IActionResult> ExportJson(int id)
    {
        var presentation = await _repo.GetPresentationByIdAsync(id);
        if (presentation is null) return NotFound();

        var json = JsonSerializer.Serialize(presentation, IndentedCamelJsonOptions);
        return File(Encoding.UTF8.GetBytes(json), "application/json", $"{SanitizeFileName(presentation.Title)}.json");
    }

    [HttpPost("presentations/import")]
    public async Task<IActionResult> ImportJson([FromBody] JsonElement payload)
    {
        var newId = await _repo.ImportPresentationJsonAsync(payload.GetRawText(), ClientIp, CurrentUsername);
        return Ok(new { presentationId = newId });
    }

    [HttpGet("presentations/{id:int}/export/pptx")]
    public async Task<IActionResult> ExportPptx(int id)
    {
        var presentation = await _repo.GetPresentationByIdAsync(id);
        if (presentation is null) return NotFound();

        var bytes = await _exportService.ExportPptxAsync(presentation);
        return File(bytes, "application/vnd.openxmlformats-officedocument.presentationml.presentation", $"{SanitizeFileName(presentation.Title)}.pptx");
    }

    [HttpGet("presentations/{id:int}/export/pdf")]
    public async Task<IActionResult> ExportPdf(int id)
    {
        var presentation = await _repo.GetPresentationByIdAsync(id);
        if (presentation is null) return NotFound();

        var bytes = await _exportService.ExportPdfAsync(presentation);
        return File(bytes, "application/pdf", $"{SanitizeFileName(presentation.Title)}.pdf");
    }

    private static string SanitizeFileName(string? title)
    {
        var raw = string.IsNullOrWhiteSpace(title) ? "Presentation" : title.Trim();
        foreach (var ch in Path.GetInvalidFileNameChars())
        {
            raw = raw.Replace(ch, '_');
        }
        return raw;
    }
}

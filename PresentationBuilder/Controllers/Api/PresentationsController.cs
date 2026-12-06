using Microsoft.AspNetCore.Mvc;
using PresentationBuilder.Models;
using PresentationBuilder.Services;

namespace PresentationBuilder.Controllers.Api;

[ApiController]
[Route("api")]
public class PresentationsController : ControllerBase
{
    private readonly PresentationRepository _repo;
    private readonly PresentationExportService _exportService;
    private readonly IWebHostEnvironment _env;

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg",
        ".mp4", ".webm", ".ogg", ".mov"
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

    [HttpGet("presentations")]
    public async Task<IActionResult> GetPresentations()
    {
        var list = await _repo.GetAllPresentationsAsync();
        return Ok(list);
    }

    [HttpGet("presentations/{id:int}")]
    public async Task<IActionResult> GetPresentation(int id)
    {
        var presentation = await _repo.GetPresentationByIdAsync(id);
        return presentation is null ? NotFound() : Ok(presentation);
    }

    [HttpPost("presentations")]
    public async Task<IActionResult> CreatePresentation([FromBody] CreatePresentationRequest req)
    {
        var title = string.IsNullOrWhiteSpace(req.Title) ? "Untitled Presentation" : req.Title.Trim();
        var id = await _repo.CreatePresentationAsync(title, req.Description);
        var created = await _repo.GetPresentationByIdAsync(id);
        return Ok(created);
    }

    [HttpPut("presentations/{id:int}/title")]
    public async Task<IActionResult> UpdateTitle(int id, [FromBody] UpdateTitleRequest req)
    {
        var title = string.IsNullOrWhiteSpace(req.Title) ? "Untitled Presentation" : req.Title.Trim();
        await _repo.UpdatePresentationTitleAsync(id, title);
        return Ok(new { presentationId = id, title });
    }

    [HttpDelete("presentations/{id:int}")]
    public async Task<IActionResult> DeletePresentation(int id)
    {
        await _repo.DeletePresentationAsync(id);
        return NoContent();
    }

    [HttpPost("presentations/{id:int}/slides")]
    public async Task<IActionResult> AddSlide(int id, [FromBody] AddSlideRequest? req)
    {
        var slide = await _repo.AddSlideAsync(id, req?.Title, req?.BackgroundColor);
        return slide is null ? BadRequest() : Ok(slide);
    }

    [HttpPut("presentations/{id:int}/slides/reorder")]
    public async Task<IActionResult> ReorderSlides(int id, [FromBody] ReorderSlidesRequest req)
    {
        await _repo.ReorderSlidesAsync(id, req.Slides);
        return Ok(new { success = true });
    }

    [HttpPut("slides/{slideId:int}")]
    public async Task<IActionResult> UpdateSlide(int slideId, [FromBody] UpdateSlideRequest req)
    {
        var slide = await _repo.UpdateSlideAsync(slideId, req.Title, req.BackgroundColor, req.TransitionType);
        return slide is null ? NotFound() : Ok(slide);
    }

    [HttpDelete("slides/{slideId:int}")]
    public async Task<IActionResult> DeleteSlide(int slideId)
    {
        await _repo.DeleteSlideAsync(slideId);
        return NoContent();
    }

    [HttpPost("slides/{slideId:int}/elements")]
    public async Task<IActionResult> AddElement(int slideId, [FromBody] SaveElementRequest req)
    {
        var element = await _repo.AddSlideElementAsync(slideId, req);
        return element is null ? BadRequest() : Ok(element);
    }

    [HttpPut("elements/{elementId:int}")]
    public async Task<IActionResult> UpdateElement(int elementId, [FromBody] SaveElementRequest req)
    {
        var element = await _repo.UpdateSlideElementAsync(elementId, req);
        return element is null ? NotFound() : Ok(element);
    }

    [HttpDelete("elements/{elementId:int}")]
    public async Task<IActionResult> DeleteElement(int elementId)
    {
        await _repo.DeleteSlideElementAsync(elementId);
        return NoContent();
    }

    [HttpPut("slides/{slideId:int}/snapshot")]
    public async Task<IActionResult> SaveSnapshot(int slideId, [FromBody] SaveSnapshotRequest req)
    {
        var elements = await _repo.SaveSlideSnapshotAsync(slideId, req);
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

        var json = System.Text.Json.JsonSerializer.Serialize(presentation, new System.Text.Json.JsonSerializerOptions
        {
            PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase,
            WriteIndented = true
        });
        var fileName = $"{SanitizeFileName(presentation.Title)}.json";
        return File(System.Text.Encoding.UTF8.GetBytes(json), "application/json", fileName);
    }

    [HttpPost("presentations/import")]
    public async Task<IActionResult> ImportJson([FromBody] System.Text.Json.JsonElement payload)
    {
        var rawJson = payload.GetRawText();
        var newId = await _repo.ImportPresentationJsonAsync(rawJson);
        return Ok(new { presentationId = newId });
    }

    [HttpGet("presentations/{id:int}/export/pptx")]
    public async Task<IActionResult> ExportPptx(int id)
    {
        var presentation = await _repo.GetPresentationByIdAsync(id);
        if (presentation is null) return NotFound();

        var bytes = await _exportService.ExportPptxAsync(presentation);
        var fileName = $"{SanitizeFileName(presentation.Title)}.pptx";
        return File(bytes, "application/vnd.openxmlformats-officedocument.presentationml.presentation", fileName);
    }

    [HttpGet("presentations/{id:int}/export/pdf")]
    public async Task<IActionResult> ExportPdf(int id)
    {
        var presentation = await _repo.GetPresentationByIdAsync(id);
        if (presentation is null) return NotFound();

        var bytes = await _exportService.ExportPdfAsync(presentation);
        var fileName = $"{SanitizeFileName(presentation.Title)}.pdf";
        return File(bytes, "application/pdf", fileName);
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

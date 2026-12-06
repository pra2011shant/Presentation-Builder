using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PresentationBuilder.Models;
using PresentationBuilder.Services;
using System.Diagnostics;

namespace PresentationBuilder.Controllers;

[Authorize]
public class HomeController : Controller
{
    private readonly PresentationRepository _repo;

    public HomeController(PresentationRepository repo)
    {
        _repo = repo;
    }

    private string CurrentRole => User.FindFirstValue(ClaimTypes.Role) ?? "User";
    private string CurrentUsername => User.Identity?.Name ?? "User";

    public async Task<IActionResult> Index()
    {
        var menusTask = _repo.GetAppMenusAsync(CurrentRole);
        var presentationsTask = EnsureDefaultDeckAsync();
        await Task.WhenAll(menusTask, presentationsTask);

        var presentations = presentationsTask.Result;
        ViewBag.AppMenus = menusTask.Result;
        ViewBag.ActiveNav = "dashboard";
        ViewBag.ActivePresentationId = presentations.FirstOrDefault()?.PresentationId;
        ViewBag.BodyClass = "bg-light";
        return View(presentations);
    }

    public async Task<IActionResult> Editor(int? id)
    {
        var menusTask = _repo.GetAppMenusAsync(CurrentRole);
        var optionsTask = _repo.GetEditorOptionsAsync();
        var presentationsTask = EnsureDefaultDeckAsync();
        await Task.WhenAll(menusTask, optionsTask, presentationsTask);

        var presentations = presentationsTask.Result;
        ViewBag.AppMenus = menusTask.Result;
        ViewBag.EditorOptions = optionsTask.Result;
        ViewBag.ActiveNav = "editor";
        ViewBag.ActivePresentationId = ResolveActiveId(id, presentations);
        ViewBag.Presentations = presentations;
        ViewBag.BodyClass = "bg-light d-flex flex-column vh-100 overflow-hidden";
        return View();
    }

    public async Task<IActionResult> Watch(int? id)
    {
        var menusTask = _repo.GetAppMenusAsync(CurrentRole);
        var presentationsTask = EnsureDefaultDeckAsync();
        await Task.WhenAll(menusTask, presentationsTask);

        var presentations = presentationsTask.Result;
        ViewBag.AppMenus = menusTask.Result;
        ViewBag.ActiveNav = "watch";
        ViewBag.ActivePresentationId = ResolveActiveId(id, presentations);
        ViewBag.Presentations = presentations;
        ViewBag.BodyClass = "bg-dark text-light d-flex flex-column vh-100 overflow-hidden";
        return View();
    }

    private async Task<List<PresentationSummaryDto>> EnsureDefaultDeckAsync()
    {
        var presentations = await _repo.GetAllPresentationsAsync();
        if (presentations.Count == 0)
        {
            await _repo.CreatePresentationAsync(
                "My First Presentation",
                "Created in Presentation Builder",
                AccountController.GetClientIp(HttpContext),
                CurrentUsername);
            presentations = await _repo.GetAllPresentationsAsync();
        }
        return presentations;
    }

    private static int ResolveActiveId(int? id, List<PresentationSummaryDto> presentations) =>
        id.HasValue && presentations.Any(p => p.PresentationId == id.Value)
            ? id.Value
            : presentations[0].PresentationId;

    [AllowAnonymous]
    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public async Task<IActionResult> Error()
    {
        ViewBag.AppMenus = await _repo.GetAppMenusAsync(CurrentRole);
        return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
    }
}

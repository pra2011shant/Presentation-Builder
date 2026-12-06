using Microsoft.AspNetCore.Mvc;
using PresentationBuilder.Models;
using PresentationBuilder.Services;
using System.Diagnostics;

namespace PresentationBuilder.Controllers;

public class HomeController : Controller
{
    private readonly PresentationRepository _repo;

    public HomeController(PresentationRepository repo)
    {
        _repo = repo;
    }

    public async Task<IActionResult> Index()
    {
        var presentations = await EnsureDefaultDeckAsync();
        ViewBag.ActiveNav = "dashboard";
        ViewBag.ActivePresentationId = presentations.FirstOrDefault()?.PresentationId;
        ViewBag.BodyClass = "master-scroll-body";
        return View(presentations);
    }

    public async Task<IActionResult> Editor(int? id)
    {
        var presentations = await EnsureDefaultDeckAsync();
        var activeId = ResolveActiveId(id, presentations);

        ViewBag.ActiveNav = "editor";
        ViewBag.ActivePresentationId = activeId;
        ViewBag.Presentations = presentations;
        ViewBag.BodyClass = "master-fixed-body";
        return View();
    }

    public async Task<IActionResult> Watch(int? id)
    {
        var presentations = await EnsureDefaultDeckAsync();
        var activeId = ResolveActiveId(id, presentations);

        ViewBag.ActiveNav = "watch";
        ViewBag.ActivePresentationId = activeId;
        ViewBag.Presentations = presentations;
        ViewBag.BodyClass = "master-scroll-body watch-theme-body";
        return View();
    }

    private async Task<List<PresentationSummaryDto>> EnsureDefaultDeckAsync()
    {
        var presentations = await _repo.GetAllPresentationsAsync();
        if (presentations.Count == 0)
        {
            await _repo.CreatePresentationAsync("My First Presentation", "Created in Presentation Builder");
            presentations = await _repo.GetAllPresentationsAsync();
        }
        return presentations;
    }

    private static int ResolveActiveId(int? id, List<PresentationSummaryDto> presentations)
    {
        return id.HasValue && presentations.Any(p => p.PresentationId == id.Value)
            ? id.Value
            : presentations[0].PresentationId;
    }

    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
    }
}

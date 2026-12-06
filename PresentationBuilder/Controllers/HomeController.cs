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

    public async Task<IActionResult> Index(int? id)
    {
        var presentations = await _repo.GetAllPresentationsAsync();
        if (presentations.Count == 0)
        {
            var newId = await _repo.CreatePresentationAsync("My First Presentation", "Created in Presentation Builder");
            presentations = await _repo.GetAllPresentationsAsync();
            id = newId;
        }

        var activeId = id.HasValue && presentations.Any(p => p.PresentationId == id.Value)
            ? id.Value
            : presentations[0].PresentationId;

        ViewBag.ActivePresentationId = activeId;
        ViewBag.Presentations = presentations;
        return View();
    }

    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
    }
}

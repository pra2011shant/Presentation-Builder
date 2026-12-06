using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PresentationBuilder.Services;

namespace PresentationBuilder.Controllers;

[Authorize(Roles = "Admin")]
public class AdminController : Controller
{
    private readonly PresentationRepository _repo;

    public AdminController(PresentationRepository repo)
    {
        _repo = repo;
    }

    private string CurrentRole => User.FindFirstValue(ClaimTypes.Role) ?? "Admin";
    private string CurrentUsername => User.Identity?.Name ?? "admin";
    private string ClientIp => AccountController.GetClientIp(HttpContext);

    [HttpGet]
    public async Task<IActionResult> Index()
    {
        var menusTask = _repo.GetAppMenusAsync(CurrentRole);
        var dataTask = _repo.GetAdminDashboardDataAsync();
        await Task.WhenAll(menusTask, dataTask);

        ViewBag.AppMenus = menusTask.Result;
        ViewBag.ActiveNav = "admin";
        ViewBag.ActivePresentationId = dataTask.Result.Presentations.FirstOrDefault(p => !p.IsDeleted)?.PresentationId;
        ViewBag.BodyClass = "master-scroll-body";
        return View(dataTask.Result);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SoftDeletePresentation(int id)
    {
        await _repo.DeletePresentationAsync(id, CurrentUsername, ClientIp, isPermanent: false);
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> RestorePresentation(int id)
    {
        await _repo.RestorePresentationAsync(id, CurrentUsername, ClientIp);
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> PermanentDeletePresentation(int id)
    {
        await _repo.DeletePresentationAsync(id, CurrentUsername, ClientIp, isPermanent: true);
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> RestoreSlide(int id)
    {
        await _repo.RestoreSlideAsync(id, CurrentUsername, ClientIp);
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> PermanentDeleteSlide(int id)
    {
        await _repo.DeleteSlideAsync(id, CurrentUsername, ClientIp, isPermanent: true);
        return RedirectToAction(nameof(Index));
    }
}

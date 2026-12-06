using System.Data;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Caching.Memory;
using PresentationBuilder.Models;

namespace PresentationBuilder.Services;

public class PresentationRepository
{
    private readonly string _connectionString;
    private readonly IMemoryCache _cache;

    private static readonly JsonSerializerOptions CamelJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public PresentationRepository(IConfiguration configuration, IMemoryCache cache)
    {
        _connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Connection string 'DefaultConnection' is not configured.");
        _cache = cache;
    }

    private SqlConnection CreateConnection() => new(_connectionString);

    private static SqlCommand CreateSpCommand(SqlConnection conn, string spName, Action<SqlParameterCollection>? configure = null)
    {
        var cmd = new SqlCommand(spName, conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        configure?.Invoke(cmd.Parameters);
        return cmd;
    }

    private async Task ExecuteNonQuerySpAsync(string spName, Action<SqlParameterCollection> configure)
    {
        await using var conn = CreateConnection();
        await using var cmd = CreateSpCommand(conn, spName, configure);
        await conn.OpenAsync();
        await cmd.ExecuteNonQueryAsync();
    }

    private async Task<int> ExecuteScalarIntSpAsync(string spName, Action<SqlParameterCollection> configure)
    {
        await using var conn = CreateConnection();
        await using var cmd = CreateSpCommand(conn, spName, configure);
        await conn.OpenAsync();
        var result = await cmd.ExecuteScalarAsync();
        return Convert.ToInt32(result);
    }

    private async Task<T?> ExecuteSingleReaderSpAsync<T>(
        string spName,
        Action<SqlParameterCollection> configure,
        Func<SqlDataReader, T> map) where T : class
    {
        await using var conn = CreateConnection();
        await using var cmd = CreateSpCommand(conn, spName, configure);
        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();
        return await reader.ReadAsync() ? map(reader) : null;
    }

    public Task<UserSessionDto?> AuthenticateUserAsync(string username, string passwordHash, string? ipAddress) =>
        ExecuteSingleReaderSpAsync("dbo.sp_AuthenticateUser", p =>
        {
            p.AddWithValue("@Username", username);
            p.AddWithValue("@PasswordHash", passwordHash);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
        }, r => new UserSessionDto
        {
            UserId = r.GetInt32(r.GetOrdinal("UserId")),
            Username = r.GetString(r.GetOrdinal("Username")),
            FullName = r.GetString(r.GetOrdinal("FullName")),
            Role = r.GetString(r.GetOrdinal("Role"))
        });

    public Task<List<AppMenuDto>> GetAppMenusAsync(string? role) =>
        _cache.GetOrCreateAsync($"app_menus_v2_{role ?? "User"}", async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(10);
            var menus = new List<AppMenuDto>();

            await using var conn = CreateConnection();
            await using var cmd = CreateSpCommand(conn, "dbo.sp_GetAppMenus",
                p => p.AddWithValue("@Role", (object?)role ?? DBNull.Value));
            await conn.OpenAsync();
            await using var reader = await cmd.ExecuteReaderAsync();

            var oId = reader.GetOrdinal("MenuId");
            var oKey = reader.GetOrdinal("MenuKey");
            var oTitle = reader.GetOrdinal("Title");
            var oRoute = reader.GetOrdinal("RoutePath");
            var oIcon = reader.GetOrdinal("IconName");
            var oOrder = reader.GetOrdinal("DisplayOrder");
            var oPlay = reader.GetOrdinal("IsPlayButton");
            var oRole = reader.GetOrdinal("RequiredRole");

            while (await reader.ReadAsync())
            {
                menus.Add(new AppMenuDto
                {
                    MenuId = reader.GetInt32(oId),
                    MenuKey = reader.GetString(oKey),
                    Title = reader.GetString(oTitle),
                    RoutePath = reader.GetString(oRoute),
                    IconName = reader.GetString(oIcon),
                    DisplayOrder = reader.GetInt32(oOrder),
                    IsPlayButton = reader.GetBoolean(oPlay),
                    RequiredRole = reader.IsDBNull(oRole) ? null : reader.GetString(oRole)
                });
            }
            return menus;
        })!;

    public Task<List<EditorOptionDto>> GetEditorOptionsAsync() =>
        _cache.GetOrCreateAsync("editor_options_v2", async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(10);
            var options = new List<EditorOptionDto>();

            await using var conn = CreateConnection();
            await using var cmd = CreateSpCommand(conn, "dbo.sp_GetEditorConfig");
            await conn.OpenAsync();
            await using var reader = await cmd.ExecuteReaderAsync();

            var oId = reader.GetOrdinal("OptionId");
            var oCat = reader.GetOrdinal("Category");
            var oVal = reader.GetOrdinal("OptionValue");
            var oLbl = reader.GetOrdinal("OptionLabel");
            var oOrd = reader.GetOrdinal("DisplayOrder");
            var oDef = reader.GetOrdinal("IsDefault");

            while (await reader.ReadAsync())
            {
                options.Add(new EditorOptionDto
                {
                    OptionId = reader.GetInt32(oId),
                    Category = reader.GetString(oCat),
                    OptionValue = reader.GetString(oVal),
                    OptionLabel = reader.GetString(oLbl),
                    DisplayOrder = reader.GetInt32(oOrd),
                    IsDefault = reader.GetBoolean(oDef)
                });
            }
            return options;
        })!;

    public async Task<List<PresentationSummaryDto>> GetAllPresentationsAsync()
    {
        var list = new List<PresentationSummaryDto>();
        var map = new Dictionary<int, PresentationSummaryDto>();

        await using var conn = CreateConnection();
        await using var cmd = CreateSpCommand(conn, "dbo.sp_GetAllPresentations");

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();

        var oId = reader.GetOrdinal("PresentationId");
        var oTitle = reader.GetOrdinal("Title");
        var oDesc = reader.GetOrdinal("Description");
        var oCreated = reader.GetOrdinal("CreatedAt");
        var oUpdated = reader.GetOrdinal("UpdatedAt");
        var oSlides = reader.GetOrdinal("SlideCount");
        var oElems = reader.GetOrdinal("ElementCount");
        var oBg = reader.GetOrdinal("FirstSlideBgColor");

        while (await reader.ReadAsync())
        {
            var dto = new PresentationSummaryDto
            {
                PresentationId = reader.GetInt32(oId),
                Title = reader.GetString(oTitle),
                Description = reader.IsDBNull(oDesc) ? null : reader.GetString(oDesc),
                CreatedAt = reader.GetDateTime(oCreated),
                UpdatedAt = reader.GetDateTime(oUpdated),
                SlideCount = reader.GetInt32(oSlides),
                ElementCount = reader.GetInt32(oElems),
                FirstSlideBgColor = reader.IsDBNull(oBg) ? "#ffffff" : reader.GetString(oBg)
            };
            list.Add(dto);
            map[dto.PresentationId] = dto;
        }

        if (await reader.NextResultAsync())
        {
            var oPresId = reader.GetOrdinal("PresentationId");
            var eo = ElementOrdinals.From(reader);
            while (await reader.ReadAsync())
            {
                var presId = reader.GetInt32(oPresId);
                if (map.TryGetValue(presId, out var dto))
                {
                    dto.PreviewElements.Add(ReadSlideElement(reader, eo));
                }
            }
        }

        return list;
    }

    public async Task<AdminDashboardDto> GetAdminDashboardDataAsync()
    {
        var result = new AdminDashboardDto();

        await using var conn = CreateConnection();
        await using var cmd = CreateSpCommand(conn, "dbo.sp_GetAdminDashboardData");
        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();

        var oId = reader.GetOrdinal("PresentationId");
        var oTitle = reader.GetOrdinal("Title");
        var oDesc = reader.GetOrdinal("Description");
        var oCreated = reader.GetOrdinal("CreatedAt");
        var oUpdated = reader.GetOrdinal("UpdatedAt");
        var oDel = reader.GetOrdinal("IsDeleted");
        var oSc = reader.GetOrdinal("SlideCount");
        var oDsc = reader.GetOrdinal("DeletedSlideCount");
        var oEc = reader.GetOrdinal("ElementCount");

        while (await reader.ReadAsync())
        {
            result.Presentations.Add(new AdminPresentationItemDto
            {
                PresentationId = reader.GetInt32(oId),
                Title = reader.GetString(oTitle),
                Description = reader.IsDBNull(oDesc) ? null : reader.GetString(oDesc),
                CreatedAt = reader.GetDateTime(oCreated),
                UpdatedAt = reader.GetDateTime(oUpdated),
                IsDeleted = reader.GetBoolean(oDel),
                SlideCount = reader.GetInt32(oSc),
                DeletedSlideCount = reader.GetInt32(oDsc),
                ElementCount = reader.GetInt32(oEc)
            });
        }

        if (await reader.NextResultAsync())
        {
            var oSlideId = reader.GetOrdinal("SlideId");
            var oPresId = reader.GetOrdinal("PresentationId");
            var oPresTitle = reader.GetOrdinal("PresentationTitle");
            var oSlideTitle = reader.GetOrdinal("SlideTitle");
            var oBg = reader.GetOrdinal("BackgroundColor");
            var oUpd = reader.GetOrdinal("UpdatedAt");

            while (await reader.ReadAsync())
            {
                result.DeletedSlides.Add(new AdminDeletedSlideDto
                {
                    SlideId = reader.GetInt32(oSlideId),
                    PresentationId = reader.GetInt32(oPresId),
                    PresentationTitle = reader.GetString(oPresTitle),
                    SlideTitle = reader.IsDBNull(oSlideTitle) ? null : reader.GetString(oSlideTitle),
                    BackgroundColor = reader.GetString(oBg),
                    UpdatedAt = reader.GetDateTime(oUpd)
                });
            }
        }

        if (await reader.NextResultAsync())
        {
            var oUid = reader.GetOrdinal("UserId");
            var oUname = reader.GetOrdinal("Username");
            var oFname = reader.GetOrdinal("FullName");
            var oRole = reader.GetOrdinal("Role");
            var oAct = reader.GetOrdinal("IsActive");
            var oCr = reader.GetOrdinal("CreatedAt");

            while (await reader.ReadAsync())
            {
                result.Users.Add(new AdminUserDto
                {
                    UserId = reader.GetInt32(oUid),
                    Username = reader.GetString(oUname),
                    FullName = reader.GetString(oFname),
                    Role = reader.GetString(oRole),
                    IsActive = reader.GetBoolean(oAct),
                    CreatedAt = reader.GetDateTime(oCr)
                });
            }
        }

        return result;
    }

    public Task<int> CreatePresentationAsync(string title, string? description, string? ipAddress = null, string? username = null) =>
        ExecuteScalarIntSpAsync("dbo.sp_CreatePresentation", p =>
        {
            p.AddWithValue("@Title", title);
            p.AddWithValue("@Description", (object?)description ?? DBNull.Value);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@Username", (object?)username ?? DBNull.Value);
        });

    public async Task<PresentationDetailDto?> GetPresentationByIdAsync(int presentationId, bool includeDeleted = false)
    {
        await using var conn = CreateConnection();
        await using var cmd = CreateSpCommand(conn, "dbo.sp_GetPresentationById", p =>
        {
            p.AddWithValue("@PresentationId", presentationId);
            p.AddWithValue("@IncludeDeleted", includeDeleted);
        });

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();

        if (!await reader.ReadAsync())
        {
            return null;
        }

        var oDesc = reader.GetOrdinal("Description");
        var presentation = new PresentationDetailDto
        {
            PresentationId = reader.GetInt32(reader.GetOrdinal("PresentationId")),
            Title = reader.GetString(reader.GetOrdinal("Title")),
            Description = reader.IsDBNull(oDesc) ? null : reader.GetString(oDesc),
            CreatedAt = reader.GetDateTime(reader.GetOrdinal("CreatedAt")),
            UpdatedAt = reader.GetDateTime(reader.GetOrdinal("UpdatedAt"))
        };

        var slideMap = new Dictionary<int, SlideDto>();
        if (await reader.NextResultAsync())
        {
            var so = SlideOrdinals.From(reader);
            while (await reader.ReadAsync())
            {
                var slide = ReadSlide(reader, so);
                presentation.Slides.Add(slide);
                slideMap[slide.SlideId] = slide;
            }
        }

        if (await reader.NextResultAsync())
        {
            var eo = ElementOrdinals.From(reader);
            while (await reader.ReadAsync())
            {
                var element = ReadSlideElement(reader, eo);
                if (slideMap.TryGetValue(element.SlideId, out var slide))
                {
                    slide.Elements.Add(element);
                }
            }
        }

        return presentation;
    }

    public Task UpdatePresentationTitleAsync(int presentationId, string title, string? ipAddress = null, string? username = null) =>
        ExecuteNonQuerySpAsync("dbo.sp_UpdatePresentationTitle", p =>
        {
            p.AddWithValue("@PresentationId", presentationId);
            p.AddWithValue("@Title", title);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@Username", (object?)username ?? DBNull.Value);
        });

    public Task DeletePresentationAsync(int presentationId, string? deletedBy = null, string? ipAddress = null, bool isPermanent = false) =>
        ExecuteNonQuerySpAsync("dbo.sp_DeletePresentation", p =>
        {
            p.AddWithValue("@PresentationId", presentationId);
            p.AddWithValue("@DeletedBy", (object?)deletedBy ?? DBNull.Value);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@IsPermanent", isPermanent);
        });

    public Task RestorePresentationAsync(int presentationId, string? restoredBy = null, string? ipAddress = null) =>
        ExecuteNonQuerySpAsync("dbo.sp_RestorePresentation", p =>
        {
            p.AddWithValue("@PresentationId", presentationId);
            p.AddWithValue("@RestoredBy", (object?)restoredBy ?? DBNull.Value);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
        });

    public Task<SlideDto?> AddSlideAsync(int presentationId, string? title, string? backgroundColor, string? ipAddress = null, string? username = null) =>
        ExecuteSingleReaderSpAsync("dbo.sp_AddSlide", p =>
        {
            p.AddWithValue("@PresentationId", presentationId);
            p.AddWithValue("@Title", (object?)title ?? DBNull.Value);
            p.AddWithValue("@BackgroundColor", string.IsNullOrWhiteSpace(backgroundColor) ? "#ffffff" : backgroundColor);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@Username", (object?)username ?? DBNull.Value);
        }, r => ReadSlide(r, SlideOrdinals.From(r)));

    public Task<SlideDto?> DuplicateSlideAsync(int slideId, string? ipAddress = null, string? username = null) =>
        ExecuteSingleReaderSpAsync("dbo.sp_DuplicateSlide", p =>
        {
            p.AddWithValue("@SlideId", slideId);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@Username", (object?)username ?? DBNull.Value);
        }, r => ReadSlide(r, SlideOrdinals.From(r)));

    public Task<SlideDto?> UpdateSlideAsync(int slideId, string? title, string backgroundColor, string transitionType, string? ipAddress = null, string? username = null) =>
        ExecuteSingleReaderSpAsync("dbo.sp_UpdateSlide", p =>
        {
            p.AddWithValue("@SlideId", slideId);
            p.AddWithValue("@Title", (object?)title ?? DBNull.Value);
            p.AddWithValue("@BackgroundColor", backgroundColor);
            p.AddWithValue("@TransitionType", transitionType);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@Username", (object?)username ?? DBNull.Value);
        }, r => ReadSlide(r, SlideOrdinals.From(r)));

    public Task DeleteSlideAsync(int slideId, string? deletedBy = null, string? ipAddress = null, bool isPermanent = false) =>
        ExecuteNonQuerySpAsync("dbo.sp_DeleteSlide", p =>
        {
            p.AddWithValue("@SlideId", slideId);
            p.AddWithValue("@DeletedBy", (object?)deletedBy ?? DBNull.Value);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@IsPermanent", isPermanent);
        });

    public Task RestoreSlideAsync(int slideId, string? restoredBy = null, string? ipAddress = null) =>
        ExecuteNonQuerySpAsync("dbo.sp_RestoreSlide", p =>
        {
            p.AddWithValue("@SlideId", slideId);
            p.AddWithValue("@RestoredBy", (object?)restoredBy ?? DBNull.Value);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
        });

    public Task ReorderSlidesAsync(int presentationId, List<SlideOrderItem> items, string? ipAddress = null, string? username = null)
    {
        var json = JsonSerializer.Serialize(items, CamelJsonOptions);
        return ExecuteNonQuerySpAsync("dbo.sp_ReorderSlides", p =>
        {
            p.AddWithValue("@PresentationId", presentationId);
            p.AddWithValue("@SlideOrderJson", json);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@Username", (object?)username ?? DBNull.Value);
        });
    }

    public Task<SlideElementDto?> AddSlideElementAsync(int slideId, SaveElementRequest req, string? ipAddress = null, string? username = null) =>
        ExecuteSingleReaderSpAsync("dbo.sp_AddSlideElement", p =>
        {
            p.AddWithValue("@SlideId", slideId);
            p.AddWithValue("@ElementType", req.ElementType);
            AddElementCommonParams(p, req, ipAddress, username);
        }, r => ReadSlideElement(r, ElementOrdinals.From(r)));

    public Task<SlideElementDto?> UpdateSlideElementAsync(int elementId, SaveElementRequest req, string? ipAddress = null, string? username = null) =>
        ExecuteSingleReaderSpAsync("dbo.sp_UpdateSlideElement", p =>
        {
            p.AddWithValue("@ElementId", elementId);
            AddElementCommonParams(p, req, ipAddress, username);
        }, r => ReadSlideElement(r, ElementOrdinals.From(r)));

    public Task DeleteSlideElementAsync(int elementId, string? deletedBy = null, string? ipAddress = null, bool isPermanent = false) =>
        ExecuteNonQuerySpAsync("dbo.sp_DeleteSlideElement", p =>
        {
            p.AddWithValue("@ElementId", elementId);
            p.AddWithValue("@DeletedBy", (object?)deletedBy ?? DBNull.Value);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@IsPermanent", isPermanent);
        });

    public async Task<List<SlideElementDto>> SaveSlideSnapshotAsync(int slideId, SaveSnapshotRequest req, string? ipAddress = null, string? username = null)
    {
        var json = JsonSerializer.Serialize(req.Elements, CamelJsonOptions);
        var elements = new List<SlideElementDto>();

        await using var conn = CreateConnection();
        await using var cmd = CreateSpCommand(conn, "dbo.sp_SaveSlideSnapshot", p =>
        {
            p.AddWithValue("@SlideId", slideId);
            p.AddWithValue("@BackgroundColor", req.BackgroundColor);
            p.AddWithValue("@TransitionType", req.TransitionType);
            p.AddWithValue("@ElementsJson", json);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@Username", (object?)username ?? DBNull.Value);
        });

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();
        var eo = ElementOrdinals.From(reader);
        while (await reader.ReadAsync())
        {
            elements.Add(ReadSlideElement(reader, eo));
        }

        return elements;
    }

    public Task<int> ImportPresentationJsonAsync(string presentationJson, string? ipAddress = null, string? username = null) =>
        ExecuteScalarIntSpAsync("dbo.sp_ImportPresentationJson", p =>
        {
            p.AddWithValue("@PresentationJson", presentationJson);
            p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
            p.AddWithValue("@Username", (object?)username ?? DBNull.Value);
        });

    private static void AddElementCommonParams(SqlParameterCollection p, SaveElementRequest req, string? ipAddress, string? username)
    {
        p.AddWithValue("@Content", (object?)req.Content ?? DBNull.Value);
        p.AddWithValue("@PosX", req.PosX);
        p.AddWithValue("@PosY", req.PosY);
        p.AddWithValue("@Width", req.Width);
        p.AddWithValue("@Height", req.Height);
        p.AddWithValue("@ZIndex", req.ZIndex);
        p.AddWithValue("@StyleJson", (object?)req.StyleJson ?? DBNull.Value);
        p.AddWithValue("@IpAddress", (object?)ipAddress ?? DBNull.Value);
        p.AddWithValue("@Username", (object?)username ?? DBNull.Value);
    }

    private readonly record struct SlideOrdinals(int SlideId, int PresentationId, int SlideOrder, int Title, int BackgroundColor, int TransitionType)
    {
        public static SlideOrdinals From(SqlDataReader r) => new(
            r.GetOrdinal("SlideId"),
            r.GetOrdinal("PresentationId"),
            r.GetOrdinal("SlideOrder"),
            r.GetOrdinal("Title"),
            r.GetOrdinal("BackgroundColor"),
            r.GetOrdinal("TransitionType"));
    }

    private readonly record struct ElementOrdinals(int ElementId, int SlideId, int ElementType, int Content, int PosX, int PosY, int Width, int Height, int ZIndex, int StyleJson)
    {
        public static ElementOrdinals From(SqlDataReader r) => new(
            r.GetOrdinal("ElementId"),
            r.GetOrdinal("SlideId"),
            r.GetOrdinal("ElementType"),
            r.GetOrdinal("Content"),
            r.GetOrdinal("PosX"),
            r.GetOrdinal("PosY"),
            r.GetOrdinal("Width"),
            r.GetOrdinal("Height"),
            r.GetOrdinal("ZIndex"),
            r.GetOrdinal("StyleJson"));
    }

    private static SlideDto ReadSlide(SqlDataReader r, SlideOrdinals o) => new()
    {
        SlideId = r.GetInt32(o.SlideId),
        PresentationId = r.GetInt32(o.PresentationId),
        SlideOrder = r.GetInt32(o.SlideOrder),
        Title = r.IsDBNull(o.Title) ? null : r.GetString(o.Title),
        BackgroundColor = r.GetString(o.BackgroundColor),
        TransitionType = r.GetString(o.TransitionType)
    };

    private static SlideElementDto ReadSlideElement(SqlDataReader r, ElementOrdinals o) => new()
    {
        ElementId = r.GetInt32(o.ElementId),
        SlideId = r.GetInt32(o.SlideId),
        ElementType = r.GetString(o.ElementType),
        Content = r.IsDBNull(o.Content) ? null : r.GetString(o.Content),
        PosX = r.GetDouble(o.PosX),
        PosY = r.GetDouble(o.PosY),
        Width = r.GetDouble(o.Width),
        Height = r.GetDouble(o.Height),
        ZIndex = r.GetInt32(o.ZIndex),
        StyleJson = r.IsDBNull(o.StyleJson) ? null : r.GetString(o.StyleJson)
    };
}

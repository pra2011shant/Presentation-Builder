using System.Data;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using PresentationBuilder.Models;

namespace PresentationBuilder.Services;

public class PresentationRepository
{
    private readonly string _connectionString;

    private static readonly JsonSerializerOptions CamelJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public PresentationRepository(IConfiguration configuration)
    {
        _connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Connection string 'DefaultConnection' is not configured.");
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

    public async Task<List<PresentationSummaryDto>> GetAllPresentationsAsync()
    {
        var list = new List<PresentationSummaryDto>();
        var map = new Dictionary<int, PresentationSummaryDto>();

        await using var conn = CreateConnection();
        await using var cmd = CreateSpCommand(conn, "dbo.sp_GetAllPresentations");

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            var dto = new PresentationSummaryDto
            {
                PresentationId = reader.GetInt32(reader.GetOrdinal("PresentationId")),
                Title = reader.GetString(reader.GetOrdinal("Title")),
                Description = reader.IsDBNull(reader.GetOrdinal("Description"))
                    ? null
                    : reader.GetString(reader.GetOrdinal("Description")),
                CreatedAt = reader.GetDateTime(reader.GetOrdinal("CreatedAt")),
                UpdatedAt = reader.GetDateTime(reader.GetOrdinal("UpdatedAt")),
                SlideCount = reader.GetInt32(reader.GetOrdinal("SlideCount")),
                ElementCount = reader.GetInt32(reader.GetOrdinal("ElementCount")),
                FirstSlideBgColor = reader.IsDBNull(reader.GetOrdinal("FirstSlideBgColor"))
                    ? "#ffffff"
                    : reader.GetString(reader.GetOrdinal("FirstSlideBgColor"))
            };
            list.Add(dto);
            map[dto.PresentationId] = dto;
        }

        if (await reader.NextResultAsync())
        {
            while (await reader.ReadAsync())
            {
                var presId = reader.GetInt32(reader.GetOrdinal("PresentationId"));
                if (map.TryGetValue(presId, out var dto))
                {
                    dto.PreviewElements.Add(ReadSlideElement(reader));
                }
            }
        }

        return list;
    }

    public Task<int> CreatePresentationAsync(string title, string? description) =>
        ExecuteScalarIntSpAsync("dbo.sp_CreatePresentation", p =>
        {
            p.AddWithValue("@Title", title);
            p.AddWithValue("@Description", (object?)description ?? DBNull.Value);
        });

    public async Task<PresentationDetailDto?> GetPresentationByIdAsync(int presentationId)
    {
        await using var conn = CreateConnection();
        await using var cmd = CreateSpCommand(conn, "dbo.sp_GetPresentationById",
            p => p.AddWithValue("@PresentationId", presentationId));

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();

        if (!await reader.ReadAsync())
        {
            return null;
        }

        var presentation = new PresentationDetailDto
        {
            PresentationId = reader.GetInt32(reader.GetOrdinal("PresentationId")),
            Title = reader.GetString(reader.GetOrdinal("Title")),
            Description = reader.IsDBNull(reader.GetOrdinal("Description"))
                ? null
                : reader.GetString(reader.GetOrdinal("Description")),
            CreatedAt = reader.GetDateTime(reader.GetOrdinal("CreatedAt")),
            UpdatedAt = reader.GetDateTime(reader.GetOrdinal("UpdatedAt"))
        };

        var slideMap = new Dictionary<int, SlideDto>();
        if (await reader.NextResultAsync())
        {
            while (await reader.ReadAsync())
            {
                var slide = ReadSlide(reader);
                presentation.Slides.Add(slide);
                slideMap[slide.SlideId] = slide;
            }
        }

        if (await reader.NextResultAsync())
        {
            while (await reader.ReadAsync())
            {
                var element = ReadSlideElement(reader);
                if (slideMap.TryGetValue(element.SlideId, out var slide))
                {
                    slide.Elements.Add(element);
                }
            }
        }

        return presentation;
    }

    public Task UpdatePresentationTitleAsync(int presentationId, string title) =>
        ExecuteNonQuerySpAsync("dbo.sp_UpdatePresentationTitle", p =>
        {
            p.AddWithValue("@PresentationId", presentationId);
            p.AddWithValue("@Title", title);
        });

    public Task DeletePresentationAsync(int presentationId) =>
        ExecuteNonQuerySpAsync("dbo.sp_DeletePresentation",
            p => p.AddWithValue("@PresentationId", presentationId));

    public Task<SlideDto?> AddSlideAsync(int presentationId, string? title, string? backgroundColor) =>
        ExecuteSingleReaderSpAsync("dbo.sp_AddSlide", p =>
        {
            p.AddWithValue("@PresentationId", presentationId);
            p.AddWithValue("@Title", (object?)title ?? DBNull.Value);
            p.AddWithValue("@BackgroundColor", string.IsNullOrWhiteSpace(backgroundColor) ? "#ffffff" : backgroundColor);
        }, ReadSlide);

    public Task<SlideDto?> DuplicateSlideAsync(int slideId) =>
        ExecuteSingleReaderSpAsync("dbo.sp_DuplicateSlide",
            p => p.AddWithValue("@SlideId", slideId), ReadSlide);

    public Task<SlideDto?> UpdateSlideAsync(int slideId, string? title, string backgroundColor, string transitionType) =>
        ExecuteSingleReaderSpAsync("dbo.sp_UpdateSlide", p =>
        {
            p.AddWithValue("@SlideId", slideId);
            p.AddWithValue("@Title", (object?)title ?? DBNull.Value);
            p.AddWithValue("@BackgroundColor", backgroundColor);
            p.AddWithValue("@TransitionType", transitionType);
        }, ReadSlide);

    public Task DeleteSlideAsync(int slideId) =>
        ExecuteNonQuerySpAsync("dbo.sp_DeleteSlide",
            p => p.AddWithValue("@SlideId", slideId));

    public Task ReorderSlidesAsync(int presentationId, List<SlideOrderItem> items)
    {
        var json = JsonSerializer.Serialize(items, CamelJsonOptions);
        return ExecuteNonQuerySpAsync("dbo.sp_ReorderSlides", p =>
        {
            p.AddWithValue("@PresentationId", presentationId);
            p.AddWithValue("@SlideOrderJson", json);
        });
    }

    public Task<SlideElementDto?> AddSlideElementAsync(int slideId, SaveElementRequest req) =>
        ExecuteSingleReaderSpAsync("dbo.sp_AddSlideElement", p =>
        {
            p.AddWithValue("@SlideId", slideId);
            p.AddWithValue("@ElementType", req.ElementType);
            AddElementCommonParams(p, req);
        }, ReadSlideElement);

    public Task<SlideElementDto?> UpdateSlideElementAsync(int elementId, SaveElementRequest req) =>
        ExecuteSingleReaderSpAsync("dbo.sp_UpdateSlideElement", p =>
        {
            p.AddWithValue("@ElementId", elementId);
            AddElementCommonParams(p, req);
        }, ReadSlideElement);

    public Task DeleteSlideElementAsync(int elementId) =>
        ExecuteNonQuerySpAsync("dbo.sp_DeleteSlideElement",
            p => p.AddWithValue("@ElementId", elementId));

    public async Task<List<SlideElementDto>> SaveSlideSnapshotAsync(int slideId, SaveSnapshotRequest req)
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
        });

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            elements.Add(ReadSlideElement(reader));
        }

        return elements;
    }

    public Task<int> ImportPresentationJsonAsync(string presentationJson) =>
        ExecuteScalarIntSpAsync("dbo.sp_ImportPresentationJson",
            p => p.AddWithValue("@PresentationJson", presentationJson));

    private static void AddElementCommonParams(SqlParameterCollection p, SaveElementRequest req)
    {
        p.AddWithValue("@Content", (object?)req.Content ?? DBNull.Value);
        p.AddWithValue("@PosX", req.PosX);
        p.AddWithValue("@PosY", req.PosY);
        p.AddWithValue("@Width", req.Width);
        p.AddWithValue("@Height", req.Height);
        p.AddWithValue("@ZIndex", req.ZIndex);
        p.AddWithValue("@StyleJson", (object?)req.StyleJson ?? DBNull.Value);
    }

    private static SlideDto ReadSlide(SqlDataReader reader) => new()
    {
        SlideId = reader.GetInt32(reader.GetOrdinal("SlideId")),
        PresentationId = reader.GetInt32(reader.GetOrdinal("PresentationId")),
        SlideOrder = reader.GetInt32(reader.GetOrdinal("SlideOrder")),
        Title = reader.IsDBNull(reader.GetOrdinal("Title")) ? null : reader.GetString(reader.GetOrdinal("Title")),
        BackgroundColor = reader.GetString(reader.GetOrdinal("BackgroundColor")),
        TransitionType = reader.GetString(reader.GetOrdinal("TransitionType"))
    };

    private static SlideElementDto ReadSlideElement(SqlDataReader reader) => new()
    {
        ElementId = reader.GetInt32(reader.GetOrdinal("ElementId")),
        SlideId = reader.GetInt32(reader.GetOrdinal("SlideId")),
        ElementType = reader.GetString(reader.GetOrdinal("ElementType")),
        Content = reader.IsDBNull(reader.GetOrdinal("Content")) ? null : reader.GetString(reader.GetOrdinal("Content")),
        PosX = reader.GetDouble(reader.GetOrdinal("PosX")),
        PosY = reader.GetDouble(reader.GetOrdinal("PosY")),
        Width = reader.GetDouble(reader.GetOrdinal("Width")),
        Height = reader.GetDouble(reader.GetOrdinal("Height")),
        ZIndex = reader.GetInt32(reader.GetOrdinal("ZIndex")),
        StyleJson = reader.IsDBNull(reader.GetOrdinal("StyleJson")) ? null : reader.GetString(reader.GetOrdinal("StyleJson"))
    };
}

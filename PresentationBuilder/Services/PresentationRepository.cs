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

    public async Task<List<PresentationSummaryDto>> GetAllPresentationsAsync()
    {
        var list = new List<PresentationSummaryDto>();
        var map = new Dictionary<int, PresentationSummaryDto>();

        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_GetAllPresentations", conn)
        {
            CommandType = CommandType.StoredProcedure
        };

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

    public async Task<int> CreatePresentationAsync(string title, string? description)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_CreatePresentation", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@Title", title);
        cmd.Parameters.AddWithValue("@Description", (object?)description ?? DBNull.Value);

        await conn.OpenAsync();
        var result = await cmd.ExecuteScalarAsync();
        return Convert.ToInt32(result);
    }

    public async Task<PresentationDetailDto?> GetPresentationByIdAsync(int presentationId)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_GetPresentationById", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@PresentationId", presentationId);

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

    public async Task UpdatePresentationTitleAsync(int presentationId, string title)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_UpdatePresentationTitle", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@PresentationId", presentationId);
        cmd.Parameters.AddWithValue("@Title", title);

        await conn.OpenAsync();
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task DeletePresentationAsync(int presentationId)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_DeletePresentation", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@PresentationId", presentationId);

        await conn.OpenAsync();
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task<SlideDto?> AddSlideAsync(int presentationId, string? title, string? backgroundColor)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_AddSlide", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@PresentationId", presentationId);
        cmd.Parameters.AddWithValue("@Title", (object?)title ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@BackgroundColor", string.IsNullOrWhiteSpace(backgroundColor) ? "#ffffff" : backgroundColor);

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();
        return await reader.ReadAsync() ? ReadSlide(reader) : null;
    }

    public async Task<SlideDto?> UpdateSlideAsync(int slideId, string? title, string backgroundColor, string transitionType)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_UpdateSlide", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@SlideId", slideId);
        cmd.Parameters.AddWithValue("@Title", (object?)title ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@BackgroundColor", backgroundColor);
        cmd.Parameters.AddWithValue("@TransitionType", transitionType);

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();
        return await reader.ReadAsync() ? ReadSlide(reader) : null;
    }

    public async Task DeleteSlideAsync(int slideId)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_DeleteSlide", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@SlideId", slideId);

        await conn.OpenAsync();
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task ReorderSlidesAsync(int presentationId, List<SlideOrderItem> items)
    {
        var json = JsonSerializer.Serialize(items, CamelJsonOptions);
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_ReorderSlides", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@PresentationId", presentationId);
        cmd.Parameters.AddWithValue("@SlideOrderJson", json);

        await conn.OpenAsync();
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task<SlideElementDto?> AddSlideElementAsync(int slideId, SaveElementRequest req)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_AddSlideElement", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@SlideId", slideId);
        cmd.Parameters.AddWithValue("@ElementType", req.ElementType);
        cmd.Parameters.AddWithValue("@Content", (object?)req.Content ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@PosX", req.PosX);
        cmd.Parameters.AddWithValue("@PosY", req.PosY);
        cmd.Parameters.AddWithValue("@Width", req.Width);
        cmd.Parameters.AddWithValue("@Height", req.Height);
        cmd.Parameters.AddWithValue("@ZIndex", req.ZIndex);
        cmd.Parameters.AddWithValue("@StyleJson", (object?)req.StyleJson ?? DBNull.Value);

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();
        return await reader.ReadAsync() ? ReadSlideElement(reader) : null;
    }

    public async Task<SlideElementDto?> UpdateSlideElementAsync(int elementId, SaveElementRequest req)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_UpdateSlideElement", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@ElementId", elementId);
        cmd.Parameters.AddWithValue("@Content", (object?)req.Content ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@PosX", req.PosX);
        cmd.Parameters.AddWithValue("@PosY", req.PosY);
        cmd.Parameters.AddWithValue("@Width", req.Width);
        cmd.Parameters.AddWithValue("@Height", req.Height);
        cmd.Parameters.AddWithValue("@ZIndex", req.ZIndex);
        cmd.Parameters.AddWithValue("@StyleJson", (object?)req.StyleJson ?? DBNull.Value);

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();
        return await reader.ReadAsync() ? ReadSlideElement(reader) : null;
    }

    public async Task DeleteSlideElementAsync(int elementId)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_DeleteSlideElement", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@ElementId", elementId);

        await conn.OpenAsync();
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task<List<SlideElementDto>> SaveSlideSnapshotAsync(int slideId, SaveSnapshotRequest req)
    {
        var json = JsonSerializer.Serialize(req.Elements, CamelJsonOptions);
        var elements = new List<SlideElementDto>();

        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_SaveSlideSnapshot", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@SlideId", slideId);
        cmd.Parameters.AddWithValue("@BackgroundColor", req.BackgroundColor);
        cmd.Parameters.AddWithValue("@TransitionType", req.TransitionType);
        cmd.Parameters.AddWithValue("@ElementsJson", json);

        await conn.OpenAsync();
        await using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            elements.Add(ReadSlideElement(reader));
        }

        return elements;
    }

    public async Task<int> ImportPresentationJsonAsync(string presentationJson)
    {
        await using var conn = CreateConnection();
        await using var cmd = new SqlCommand("dbo.sp_ImportPresentationJson", conn)
        {
            CommandType = CommandType.StoredProcedure
        };
        cmd.Parameters.AddWithValue("@PresentationJson", presentationJson);

        await conn.OpenAsync();
        var result = await cmd.ExecuteScalarAsync();
        return Convert.ToInt32(result);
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

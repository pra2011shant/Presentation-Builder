using System.Text.Json;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Presentation;
using PresentationBuilder.Models;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using A = DocumentFormat.OpenXml.Drawing;
using P = DocumentFormat.OpenXml.Presentation;

namespace PresentationBuilder.Services;

public class PresentationExportService
{
    private const long EmuPerPx = 12700L; // 960px * 12700 = 12,192,000 EMUs (13.333 in), 540px * 12700 = 6,858,000 EMUs (7.5 in)
    private const int CanvasWidth = 960;
    private const int CanvasHeight = 540;

    private static readonly JsonSerializerOptions StyleJsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private readonly IWebHostEnvironment _env;
    private readonly IHttpClientFactory _httpClientFactory;

    public PresentationExportService(IWebHostEnvironment env, IHttpClientFactory httpClientFactory)
    {
        _env = env;
        _httpClientFactory = httpClientFactory;
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public async Task<byte[]> ExportPptxAsync(PresentationDetailDto presentation)
    {
        using var ms = new MemoryStream();
        using (var pptDoc = PresentationDocument.Create(ms, PresentationDocumentType.Presentation, true))
        {
            var presentationPart = pptDoc.AddPresentationPart();
            presentationPart.Presentation = new P.Presentation
            {
                SlideSize = new P.SlideSize
                {
                    Cx = (int)(CanvasWidth * EmuPerPx),
                    Cy = (int)(CanvasHeight * EmuPerPx),
                    Type = P.SlideSizeValues.Custom
                },
                NotesSize = new P.NotesSize
                {
                    Cx = 6858000,
                    Cy = 9144000
                }
            };

            var slideMasterPart = presentationPart.AddNewPart<SlideMasterPart>();
            slideMasterPart.SlideMaster = new P.SlideMaster(
                new P.CommonSlideData(new P.ShapeTree(
                    new P.NonVisualGroupShapeProperties(
                        new P.NonVisualDrawingProperties { Id = 1U, Name = "" },
                        new P.NonVisualGroupShapeDrawingProperties(),
                        new P.ApplicationNonVisualDrawingProperties()),
                    new P.GroupShapeProperties(new A.TransformGroup()))),
                new P.ColorMap
                {
                    Background1 = A.ColorSchemeIndexValues.Light1,
                    Text1 = A.ColorSchemeIndexValues.Dark1,
                    Background2 = A.ColorSchemeIndexValues.Light2,
                    Text2 = A.ColorSchemeIndexValues.Dark2,
                    Accent1 = A.ColorSchemeIndexValues.Accent1,
                    Accent2 = A.ColorSchemeIndexValues.Accent2,
                    Accent3 = A.ColorSchemeIndexValues.Accent3,
                    Accent4 = A.ColorSchemeIndexValues.Accent4,
                    Accent5 = A.ColorSchemeIndexValues.Accent5,
                    Accent6 = A.ColorSchemeIndexValues.Accent6,
                    Hyperlink = A.ColorSchemeIndexValues.Hyperlink,
                    FollowedHyperlink = A.ColorSchemeIndexValues.FollowedHyperlink
                },
                new P.SlideLayoutIdList(new P.SlideLayoutId { Id = 2147483649U, RelationshipId = "rId1" })
            );

            var slideLayoutPart = slideMasterPart.AddNewPart<SlideLayoutPart>("rId1");
            slideLayoutPart.SlideLayout = new P.SlideLayout(
                new P.CommonSlideData(new P.ShapeTree(
                    new P.NonVisualGroupShapeProperties(
                        new P.NonVisualDrawingProperties { Id = 1U, Name = "" },
                        new P.NonVisualGroupShapeDrawingProperties(),
                        new P.ApplicationNonVisualDrawingProperties()),
                    new P.GroupShapeProperties(new A.TransformGroup())))
            )
            { Type = P.SlideLayoutValues.Blank };

            var masterRelId = presentationPart.GetIdOfPart(slideMasterPart);
            presentationPart.Presentation.SlideMasterIdList = new P.SlideMasterIdList(
                new P.SlideMasterId { Id = 2147483648U, RelationshipId = masterRelId }
            );

            var slideIdList = new P.SlideIdList();
            presentationPart.Presentation.SlideIdList = slideIdList;

            uint slideIdCounter = 256U;
            foreach (var slideDto in presentation.Slides.OrderBy(s => s.SlideOrder))
            {
                var slidePart = presentationPart.AddNewPart<SlidePart>();
                slidePart.AddPart(slideLayoutPart);

                var shapeTree = new P.ShapeTree(
                    new P.NonVisualGroupShapeProperties(
                        new P.NonVisualDrawingProperties { Id = 1U, Name = "" },
                        new P.NonVisualGroupShapeDrawingProperties(),
                        new P.ApplicationNonVisualDrawingProperties()),
                    new P.GroupShapeProperties(new A.TransformGroup())
                );

                var bgHex = NormalizeHex(slideDto.BackgroundColor, "FFFFFF");
                var commonSlideData = new P.CommonSlideData(
                    new P.Background(
                        new P.BackgroundProperties(
                            new A.SolidFill(new A.RgbColorModelHex { Val = bgHex }),
                            new A.EffectList()
                        )
                    ),
                    shapeTree
                );

                uint shapeId = 2U;
                foreach (var el in slideDto.Elements.OrderBy(e => e.ZIndex).ThenBy(e => e.ElementId))
                {
                    var style = ParseStyle(el.StyleJson);
                    var x = Math.Max(0, (long)Math.Round(el.PosX * EmuPerPx));
                    var y = Math.Max(0, (long)Math.Round(el.PosY * EmuPerPx));
                    var cx = Math.Max(127000L, (long)Math.Round(el.Width * EmuPerPx));
                    var cy = Math.Max(127000L, (long)Math.Round(el.Height * EmuPerPx));
                    var rot = (int)Math.Round(style.Rotation * 60000.0);

                    if (el.ElementType == "image")
                    {
                        var imgBytes = await TryLoadMediaBytesAsync(el.Content);
                        if (imgBytes is not null)
                        {
                            var imgType = DetectImagePartType(el.Content, imgBytes.Value.ContentType);
                            var imgPart = slidePart.AddImagePart(imgType);
                            using (var imgStream = new MemoryStream(imgBytes.Value.Bytes))
                            {
                                imgPart.FeedData(imgStream);
                            }
                            var imgRelId = slidePart.GetIdOfPart(imgPart);
                            shapeTree.AppendChild(CreatePictureShape(shapeId++, imgRelId, x, y, cx, cy, rot));
                            continue;
                        }
                    }

                    var displayText = el.ElementType == "text"
                        ? (el.Content ?? string.Empty)
                        : $"[{el.ElementType.ToUpperInvariant()}] {el.Content}";

                    shapeTree.AppendChild(CreateTextShape(shapeId++, displayText, x, y, cx, cy, rot, style));
                }

                slidePart.Slide = new P.Slide(commonSlideData);
                slidePart.Slide.Save();

                var relId = presentationPart.GetIdOfPart(slidePart);
                slideIdList.AppendChild(new P.SlideId { Id = slideIdCounter++, RelationshipId = relId });
            }

            presentationPart.Presentation.Save();
        }

        return ms.ToArray();
    }

    public async Task<byte[]> ExportPdfAsync(PresentationDetailDto presentation)
    {
        var imageElements = presentation.Slides
            .SelectMany(s => s.Elements)
            .Where(e => e.ElementType == "image")
            .ToList();

        var loadedImages = await Task.WhenAll(imageElements.Select(async el => new
        {
            el.ElementId,
            Data = await TryLoadMediaBytesAsync(el.Content)
        }));

        var imageCache = loadedImages
            .Where(x => x.Data is not null)
            .ToDictionary(x => x.ElementId, x => x.Data!.Value.Bytes);

        var doc = Document.Create(container =>
        {
            foreach (var slide in presentation.Slides.OrderBy(s => s.SlideOrder))
            {
                var bgColor = "#" + NormalizeHex(slide.BackgroundColor, "FFFFFF");

                container.Page(page =>
                {
                    page.Size(new PageSize(CanvasWidth, CanvasHeight));
                    page.Margin(0);
                    page.PageColor(bgColor);

                    page.Content().Layers(layers =>
                    {
                        layers.PrimaryLayer().Width(CanvasWidth).Height(CanvasHeight);

                        foreach (var el in slide.Elements.OrderBy(e => e.ZIndex).ThenBy(e => e.ElementId))
                        {
                            var style = ParseStyle(el.StyleJson);
                            var left = (float)Math.Max(0, el.PosX);
                            var top = (float)Math.Max(0, el.PosY);
                            var width = (float)Math.Max(20, el.Width);
                            var height = (float)Math.Max(20, el.Height);

                            layers.Layer()
                                .OffsetX(left)
                                .OffsetY(top)
                                .Width(width)
                                .Height(height)
                                .Element(box =>
                                {
                                    if (!string.IsNullOrWhiteSpace(style.BackgroundColor)
                                        && !style.BackgroundColor.Equals("transparent", StringComparison.OrdinalIgnoreCase))
                                    {
                                        box = box.Background("#" + NormalizeHex(style.BackgroundColor, "FFFFFF"));
                                    }

                                    if (el.ElementType == "image" && imageCache.TryGetValue(el.ElementId, out var imgBytes))
                                    {
                                        box.Image(imgBytes).FitArea();
                                        return;
                                    }

                                    if (el.ElementType == "video")
                                    {
                                        box.Background("#0F172A").Padding(12).AlignMiddle().AlignCenter()
                                            .Text($"Video: {el.Content}")
                                            .FontColor("#F8FAFC")
                                            .FontSize(13);
                                        return;
                                    }

                                    var fontColor = "#" + NormalizeHex(style.Color, "0F172A");
                                    var paddingBox = box.PaddingHorizontal(12).PaddingVertical(8);

                                    var aligned = style.TextAlign switch
                                    {
                                        "center" => paddingBox.AlignCenter(),
                                        "right" => paddingBox.AlignRight(),
                                        _ => paddingBox.AlignLeft()
                                    };

                                    aligned.Text(txt =>
                                    {
                                        var span = txt.Span(el.Content ?? string.Empty)
                                            .FontSize((float)Math.Clamp(style.FontSize, 8, 120))
                                            .FontColor(fontColor);

                                        if (style.FontWeight is "700" or "bold") span.Bold();
                                        if (style.FontStyle == "italic") span.Italic();
                                    });
                                });
                        }
                    });
                });
            }
        });

        return doc.GeneratePdf();
    }

    private static P.Shape CreateTextShape(uint id, string text, long x, long y, long cx, long cy, int rot, ElementStyle style)
    {
        var fillElement = !string.IsNullOrWhiteSpace(style.BackgroundColor)
                          && !style.BackgroundColor.Equals("transparent", StringComparison.OrdinalIgnoreCase)
            ? (OpenXmlElement)new A.SolidFill(new A.RgbColorModelHex { Val = NormalizeHex(style.BackgroundColor, "FFFFFF") })
            : new A.NoFill();

        var align = style.TextAlign switch
        {
            "center" => A.TextAlignmentTypeValues.Center,
            "right" => A.TextAlignmentTypeValues.Right,
            _ => A.TextAlignmentTypeValues.Left
        };

        var fontName = (style.FontFamily ?? "Inter").Split(',')[0].Trim();
        var fontSizeHundredthsPt = (int)Math.Clamp(style.FontSize * 100, 800, 14000);
        var textHex = NormalizeHex(style.Color, "0F172A");
        var isBold = style.FontWeight is "700" or "bold";
        var isItalic = style.FontStyle == "italic";

        var paragraphs = new List<OpenXmlElement>();
        foreach (var line in (text ?? string.Empty).Replace("\r\n", "\n").Split('\n'))
        {
            paragraphs.Add(new A.Paragraph(
                new A.ParagraphProperties { Alignment = align },
                new A.Run(
                    new A.RunProperties
                    {
                        Language = "en-US",
                        FontSize = fontSizeHundredthsPt,
                        Bold = isBold,
                        Italic = isItalic
                    }.WithChildren(
                        new A.SolidFill(new A.RgbColorModelHex { Val = textHex }),
                        new A.LatinFont { Typeface = fontName }
                    ),
                    new A.Text(line)
                )
            ));
        }

        return new P.Shape(
            new P.NonVisualShapeProperties(
                new P.NonVisualDrawingProperties { Id = id, Name = $"TextBox {id}" },
                new P.NonVisualShapeDrawingProperties(new A.ShapeLocks { NoGrouping = true }),
                new P.ApplicationNonVisualDrawingProperties(new P.PlaceholderShape())
            ),
            new P.ShapeProperties(
                new A.Transform2D(
                    new A.Offset { X = x, Y = y },
                    new A.Extents { Cx = cx, Cy = cy }
                )
                { Rotation = rot },
                new A.PresetGeometry(new A.AdjustValueList()) { Preset = A.ShapeTypeValues.Rectangle },
                fillElement
            ),
            new P.TextBody(
                new A.BodyProperties { Wrap = A.TextWrappingValues.Square },
                new A.ListStyle()
            ).WithChildren(paragraphs.ToArray())
        );
    }

    private static P.Picture CreatePictureShape(uint id, string relId, long x, long y, long cx, long cy, int rot)
    {
        return new P.Picture(
            new P.NonVisualPictureProperties(
                new P.NonVisualDrawingProperties { Id = id, Name = $"Image {id}" },
                new P.NonVisualPictureDrawingProperties(new A.PictureLocks { NoChangeAspect = true }),
                new P.ApplicationNonVisualDrawingProperties()
            ),
            new P.BlipFill(
                new A.Blip { Embed = relId },
                new A.Stretch(new A.FillRectangle())
            ),
            new P.ShapeProperties(
                new A.Transform2D(
                    new A.Offset { X = x, Y = y },
                    new A.Extents { Cx = cx, Cy = cy }
                )
                { Rotation = rot },
                new A.PresetGeometry(new A.AdjustValueList()) { Preset = A.ShapeTypeValues.Rectangle }
            )
        );
    }

    private async Task<(byte[] Bytes, string? ContentType)?> TryLoadMediaBytesAsync(string? content)
    {
        if (string.IsNullOrWhiteSpace(content)) return null;

        try
        {
            if (content.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
            {
                var rel = content.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
                var path = Path.Combine(_env.WebRootPath, rel);
                if (File.Exists(path))
                {
                    return (await File.ReadAllBytesAsync(path), null);
                }
            }
            else if (Uri.TryCreate(content, UriKind.Absolute, out var uri)
                     && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
            {
                var client = _httpClientFactory.CreateClient();
                client.Timeout = TimeSpan.FromSeconds(8);
                using var resp = await client.GetAsync(uri);
                if (resp.IsSuccessStatusCode)
                {
                    var bytes = await resp.Content.ReadAsByteArrayAsync();
                    var ct = resp.Content.Headers.ContentType?.MediaType;
                    return (bytes, ct);
                }
            }
        }
        catch
        {
            // Ignore unreachable external media during export
        }

        return null;
    }

    private static PartTypeInfo DetectImagePartType(string? url, string? contentType)
    {
        var check = (contentType ?? url ?? string.Empty).ToLowerInvariant();
        if (check.Contains("png")) return ImagePartType.Png;
        if (check.Contains("gif")) return ImagePartType.Gif;
        return ImagePartType.Jpeg;
    }

    private static string NormalizeHex(string? input, string fallback)
    {
        if (string.IsNullOrWhiteSpace(input)) return fallback;
        var clean = input.Trim().TrimStart('#');
        return clean.Length == 6 ? clean.ToUpperInvariant() : fallback;
    }

    private static ElementStyle ParseStyle(string? styleJson)
    {
        if (string.IsNullOrWhiteSpace(styleJson)) return new ElementStyle();
        try
        {
            return JsonSerializer.Deserialize<ElementStyle>(styleJson, StyleJsonOptions) ?? new ElementStyle();
        }
        catch
        {
            return new ElementStyle();
        }
    }

    private sealed class ElementStyle
    {
        public string? FontFamily { get; set; } = "Inter";
        public double FontSize { get; set; } = 24;
        public string? FontWeight { get; set; } = "400";
        public string? FontStyle { get; set; } = "normal";
        public string? TextAlign { get; set; } = "left";
        public string? Color { get; set; } = "#0F172A";
        public string? BackgroundColor { get; set; } = "transparent";
        public double Rotation { get; set; } = 0;
    }
}

internal static class OpenXmlElementExtensions
{
    public static T WithChildren<T>(this T parent, params OpenXmlElement[] children) where T : OpenXmlCompositeElement
    {
        foreach (var child in children)
        {
            parent.AppendChild(child);
        }
        return parent;
    }
}

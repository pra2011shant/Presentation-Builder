-- ============================================================================
-- PresentationBuilder Database Schema & Stored Procedures
-- Target: SQL Server (.\SQLEXPRESS / Database: PresentationBuilder)
-- ============================================================================

IF DB_ID(N'PresentationBuilder') IS NULL
BEGIN
    CREATE DATABASE [PresentationBuilder];
END
GO

USE [PresentationBuilder];
GO

SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

-- ============================================================================
-- 1. TABLES
-- ============================================================================

IF OBJECT_ID(N'dbo.Presentations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Presentations
    (
        PresentationId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Presentations PRIMARY KEY,
        Title          NVARCHAR(200)     NOT NULL,
        Description    NVARCHAR(500)     NULL,
        CreatedAt      DATETIME2         NOT NULL CONSTRAINT DF_Presentations_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt      DATETIME2         NOT NULL CONSTRAINT DF_Presentations_UpdatedAt DEFAULT SYSUTCDATETIME()
    );
END
GO

IF OBJECT_ID(N'dbo.Slides', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Slides
    (
        SlideId         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Slides PRIMARY KEY,
        PresentationId  INT               NOT NULL,
        SlideOrder      INT               NOT NULL,
        Title           NVARCHAR(200)     NULL,
        BackgroundColor NVARCHAR(50)      NOT NULL CONSTRAINT DF_Slides_BackgroundColor DEFAULT N'#ffffff',
        TransitionType  NVARCHAR(50)      NOT NULL CONSTRAINT DF_Slides_TransitionType DEFAULT N'fade',
        CreatedAt       DATETIME2         NOT NULL CONSTRAINT DF_Slides_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt       DATETIME2         NOT NULL CONSTRAINT DF_Slides_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Slides_Presentations FOREIGN KEY (PresentationId)
            REFERENCES dbo.Presentations(PresentationId) ON DELETE CASCADE
    );

    CREATE NONCLUSTERED INDEX IX_Slides_PresentationOrder
        ON dbo.Slides (PresentationId, SlideOrder);
END
GO

IF OBJECT_ID(N'dbo.SlideElements', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SlideElements
    (
        ElementId   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SlideElements PRIMARY KEY,
        SlideId     INT               NOT NULL,
        ElementType NVARCHAR(20)      NOT NULL,
        Content     NVARCHAR(MAX)     NULL,
        PosX        FLOAT             NOT NULL CONSTRAINT DF_SlideElements_PosX DEFAULT 80,
        PosY        FLOAT             NOT NULL CONSTRAINT DF_SlideElements_PosY DEFAULT 80,
        Width       FLOAT             NOT NULL CONSTRAINT DF_SlideElements_Width DEFAULT 320,
        Height      FLOAT             NOT NULL CONSTRAINT DF_SlideElements_Height DEFAULT 120,
        ZIndex      INT               NOT NULL CONSTRAINT DF_SlideElements_ZIndex DEFAULT 1,
        StyleJson   NVARCHAR(MAX)     NULL,
        CreatedAt   DATETIME2         NOT NULL CONSTRAINT DF_SlideElements_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt   DATETIME2         NOT NULL CONSTRAINT DF_SlideElements_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_SlideElements_Slides FOREIGN KEY (SlideId)
            REFERENCES dbo.Slides(SlideId) ON DELETE CASCADE,
        CONSTRAINT CK_SlideElements_ElementType CHECK (ElementType IN (N'text', N'image', N'video'))
    );

    CREATE NONCLUSTERED INDEX IX_SlideElements_SlideZIndex
        ON dbo.SlideElements (SlideId, ZIndex, ElementId);
END
GO

-- Idempotent Data Integrity Constraints
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Slides_TransitionType')
BEGIN
    ALTER TABLE dbo.Slides
        ADD CONSTRAINT CK_Slides_TransitionType
        CHECK (TransitionType IN (N'none', N'fade', N'slide', N'zoom'));
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Slides_SlideOrder')
BEGIN
    ALTER TABLE dbo.Slides
        ADD CONSTRAINT CK_Slides_SlideOrder
        CHECK (SlideOrder >= 1);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_SlideElements_Dimensions')
BEGIN
    ALTER TABLE dbo.SlideElements
        ADD CONSTRAINT CK_SlideElements_Dimensions
        CHECK (Width > 0 AND Height > 0);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_SlideElements_StyleJson')
BEGIN
    ALTER TABLE dbo.SlideElements
        ADD CONSTRAINT CK_SlideElements_StyleJson
        CHECK (StyleJson IS NULL OR ISJSON(StyleJson) = 1);
END
GO

-- ============================================================================
-- 2. STORED PROCEDURES
-- ============================================================================

CREATE OR ALTER PROCEDURE dbo.sp_GetAllPresentations
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        p.PresentationId,
        p.Title,
        p.Description,
        p.CreatedAt,
        p.UpdatedAt,
        (SELECT COUNT(1) FROM dbo.Slides s WHERE s.PresentationId = p.PresentationId) AS SlideCount,
        (SELECT COUNT(1)
         FROM dbo.SlideElements e
         INNER JOIN dbo.Slides s ON s.SlideId = e.SlideId
         WHERE s.PresentationId = p.PresentationId) AS ElementCount,
        ISNULL((SELECT TOP 1 s.BackgroundColor
                FROM dbo.Slides s
                WHERE s.PresentationId = p.PresentationId
                ORDER BY s.SlideOrder ASC, s.SlideId ASC), N'#ffffff') AS FirstSlideBgColor
    FROM dbo.Presentations p
    ORDER BY p.UpdatedAt DESC, p.PresentationId DESC;

    ;WITH FirstSlides AS
    (
        SELECT
            PresentationId,
            SlideId,
            ROW_NUMBER() OVER (PARTITION BY PresentationId ORDER BY SlideOrder ASC, SlideId ASC) AS rn
        FROM dbo.Slides
    )
    SELECT
        fs.PresentationId,
        e.ElementId,
        e.SlideId,
        e.ElementType,
        e.Content,
        e.PosX,
        e.PosY,
        e.Width,
        e.Height,
        e.ZIndex,
        e.StyleJson
    FROM FirstSlides fs
    INNER JOIN dbo.SlideElements e ON e.SlideId = fs.SlideId
    WHERE fs.rn = 1
    ORDER BY fs.PresentationId, e.ZIndex ASC, e.ElementId ASC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_CreatePresentation
    @Title       NVARCHAR(200),
    @Description NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    INSERT INTO dbo.Presentations (Title, Description)
    VALUES (@Title, @Description);

    DECLARE @PresentationId INT = SCOPE_IDENTITY();

    INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType)
    VALUES (@PresentationId, 1, N'Title Slide', N'#ffffff', N'fade');

    DECLARE @SlideId INT = SCOPE_IDENTITY();

    INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson)
    VALUES
    (
        @SlideId,
        N'text',
        N'Presentation Builder',
        90, 150, 780, 100, 1,
        N'{"fontFamily":"Inter, Segoe UI, sans-serif","fontSize":46,"fontWeight":"700","fontStyle":"normal","textAlign":"center","color":"#1e293b","backgroundColor":"transparent","borderRadius":8,"opacity":1,"shadow":"none","animation":"fadeIn"}'
    ),
    (
        @SlideId,
        N'text',
        N'Click any element to drag, resize, or customize properties on the right.',
        140, 275, 680, 75, 2,
        N'{"fontFamily":"Inter, Segoe UI, sans-serif","fontSize":22,"fontWeight":"400","fontStyle":"normal","textAlign":"center","color":"#64748b","backgroundColor":"transparent","borderRadius":8,"opacity":1,"shadow":"none","animation":"slideUp"}'
    );

    COMMIT TRAN;

    SELECT @PresentationId AS PresentationId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_DuplicateSlide
    @SlideId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @PresentationId INT;
    DECLARE @SourceOrder INT;
    DECLARE @Title NVARCHAR(200);
    DECLARE @BackgroundColor NVARCHAR(50);
    DECLARE @TransitionType NVARCHAR(50);

    SELECT
        @PresentationId = PresentationId,
        @SourceOrder = SlideOrder,
        @Title = Title,
        @BackgroundColor = BackgroundColor,
        @TransitionType = TransitionType
    FROM dbo.Slides
    WHERE SlideId = @SlideId;

    IF @PresentationId IS NOT NULL
    BEGIN
        UPDATE dbo.Slides
        SET SlideOrder = SlideOrder + 1,
            UpdatedAt  = SYSUTCDATETIME()
        WHERE PresentationId = @PresentationId
          AND SlideOrder > @SourceOrder;

        INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType)
        VALUES (@PresentationId, @SourceOrder + 1, CONCAT(ISNULL(@Title, N'Slide'), N' (Copy)'), @BackgroundColor, @TransitionType);

        DECLARE @NewSlideId INT = SCOPE_IDENTITY();

        INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson)
        SELECT @NewSlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson
        FROM dbo.SlideElements
        WHERE SlideId = @SlideId;

        UPDATE dbo.Presentations
        SET UpdatedAt = SYSUTCDATETIME()
        WHERE PresentationId = @PresentationId;

        COMMIT TRAN;

        SELECT SlideId, PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, CreatedAt, UpdatedAt
        FROM dbo.Slides
        WHERE SlideId = @NewSlideId;
        RETURN;
    END

    COMMIT TRAN;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetPresentationById
    @PresentationId INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT PresentationId, Title, Description, CreatedAt, UpdatedAt
    FROM dbo.Presentations
    WHERE PresentationId = @PresentationId;

    SELECT SlideId, PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, CreatedAt, UpdatedAt
    FROM dbo.Slides
    WHERE PresentationId = @PresentationId
    ORDER BY SlideOrder ASC, SlideId ASC;

    SELECT
        e.ElementId,
        e.SlideId,
        e.ElementType,
        e.Content,
        e.PosX,
        e.PosY,
        e.Width,
        e.Height,
        e.ZIndex,
        e.StyleJson,
        e.CreatedAt,
        e.UpdatedAt
    FROM dbo.SlideElements e
    INNER JOIN dbo.Slides s ON s.SlideId = e.SlideId
    WHERE s.PresentationId = @PresentationId
    ORDER BY s.SlideOrder ASC, e.ZIndex ASC, e.ElementId ASC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_UpdatePresentationTitle
    @PresentationId INT,
    @Title          NVARCHAR(200)
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.Presentations
    SET Title     = @Title,
        UpdatedAt = SYSUTCDATETIME()
    WHERE PresentationId = @PresentationId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_DeletePresentation
    @PresentationId INT
AS
BEGIN
    SET NOCOUNT ON;

    DELETE FROM dbo.Presentations
    WHERE PresentationId = @PresentationId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_AddSlide
    @PresentationId  INT,
    @Title           NVARCHAR(200) = NULL,
    @BackgroundColor NVARCHAR(50)  = N'#ffffff'
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @NextOrder INT;
    SELECT @NextOrder = ISNULL(MAX(SlideOrder), 0) + 1
    FROM dbo.Slides
    WHERE PresentationId = @PresentationId;

    INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType)
    VALUES (@PresentationId, @NextOrder, ISNULL(@Title, CONCAT(N'Slide ', @NextOrder)), ISNULL(@BackgroundColor, N'#ffffff'), N'fade');

    DECLARE @SlideId INT = SCOPE_IDENTITY();

    UPDATE dbo.Presentations
    SET UpdatedAt = SYSUTCDATETIME()
    WHERE PresentationId = @PresentationId;

    COMMIT TRAN;

    SELECT SlideId, PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, CreatedAt, UpdatedAt
    FROM dbo.Slides
    WHERE SlideId = @SlideId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_UpdateSlide
    @SlideId         INT,
    @Title           NVARCHAR(200) = NULL,
    @BackgroundColor NVARCHAR(50),
    @TransitionType  NVARCHAR(50)  = N'fade'
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    UPDATE dbo.Slides
    SET Title           = COALESCE(@Title, Title),
        BackgroundColor = @BackgroundColor,
        TransitionType  = ISNULL(@TransitionType, N'fade'),
        UpdatedAt       = SYSUTCDATETIME()
    WHERE SlideId = @SlideId;

    UPDATE p
    SET p.UpdatedAt = SYSUTCDATETIME()
    FROM dbo.Presentations p
    INNER JOIN dbo.Slides s ON s.PresentationId = p.PresentationId
    WHERE s.SlideId = @SlideId;

    COMMIT TRAN;

    SELECT SlideId, PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, CreatedAt, UpdatedAt
    FROM dbo.Slides
    WHERE SlideId = @SlideId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_DeleteSlide
    @SlideId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @PresentationId INT;
    SELECT @PresentationId = PresentationId
    FROM dbo.Slides
    WHERE SlideId = @SlideId;

    IF @PresentationId IS NOT NULL
    BEGIN
        DELETE FROM dbo.Slides
        WHERE SlideId = @SlideId;

        ;WITH Ordered AS
        (
            SELECT SlideId, ROW_NUMBER() OVER (ORDER BY SlideOrder ASC, SlideId ASC) AS NewOrder
            FROM dbo.Slides
            WHERE PresentationId = @PresentationId
        )
        UPDATE s
        SET s.SlideOrder = o.NewOrder,
            s.UpdatedAt  = SYSUTCDATETIME()
        FROM dbo.Slides s
        INNER JOIN Ordered o ON o.SlideId = s.SlideId;

        UPDATE dbo.Presentations
        SET UpdatedAt = SYSUTCDATETIME()
        WHERE PresentationId = @PresentationId;
    END

    COMMIT TRAN;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_ReorderSlides
    @PresentationId INT,
    @SlideOrderJson NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    UPDATE s
    SET s.SlideOrder = j.slideOrder,
        s.UpdatedAt  = SYSUTCDATETIME()
    FROM dbo.Slides s
    INNER JOIN OPENJSON(@SlideOrderJson)
        WITH (
            slideId    INT '$.slideId',
            slideOrder INT '$.slideOrder'
        ) j ON j.slideId = s.SlideId
    WHERE s.PresentationId = @PresentationId;

    UPDATE dbo.Presentations
    SET UpdatedAt = SYSUTCDATETIME()
    WHERE PresentationId = @PresentationId;

    COMMIT TRAN;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_AddSlideElement
    @SlideId     INT,
    @ElementType NVARCHAR(20),
    @Content     NVARCHAR(MAX) = NULL,
    @PosX        FLOAT         = 80,
    @PosY        FLOAT         = 80,
    @Width       FLOAT         = 320,
    @Height      FLOAT         = 120,
    @ZIndex      INT           = 1,
    @StyleJson   NVARCHAR(MAX) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson)
    VALUES (@SlideId, @ElementType, @Content, @PosX, @PosY, @Width, @Height, @ZIndex, @StyleJson);

    DECLARE @ElementId INT = SCOPE_IDENTITY();

    UPDATE dbo.Slides
    SET UpdatedAt = SYSUTCDATETIME()
    WHERE SlideId = @SlideId;

    UPDATE p
    SET p.UpdatedAt = SYSUTCDATETIME()
    FROM dbo.Presentations p
    INNER JOIN dbo.Slides s ON s.PresentationId = p.PresentationId
    WHERE s.SlideId = @SlideId;

    COMMIT TRAN;

    SELECT ElementId, SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson, CreatedAt, UpdatedAt
    FROM dbo.SlideElements
    WHERE ElementId = @ElementId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_UpdateSlideElement
    @ElementId INT,
    @Content   NVARCHAR(MAX) = NULL,
    @PosX      FLOAT,
    @PosY      FLOAT,
    @Width     FLOAT,
    @Height    FLOAT,
    @ZIndex    INT,
    @StyleJson NVARCHAR(MAX) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    UPDATE dbo.SlideElements
    SET Content   = @Content,
        PosX      = @PosX,
        PosY      = @PosY,
        Width     = @Width,
        Height    = @Height,
        ZIndex    = @ZIndex,
        StyleJson = @StyleJson,
        UpdatedAt = SYSUTCDATETIME()
    WHERE ElementId = @ElementId;

    UPDATE s
    SET s.UpdatedAt = SYSUTCDATETIME()
    FROM dbo.Slides s
    INNER JOIN dbo.SlideElements e ON e.SlideId = s.SlideId
    WHERE e.ElementId = @ElementId;

    UPDATE p
    SET p.UpdatedAt = SYSUTCDATETIME()
    FROM dbo.Presentations p
    INNER JOIN dbo.Slides s ON s.PresentationId = p.PresentationId
    INNER JOIN dbo.SlideElements e ON e.SlideId = s.SlideId
    WHERE e.ElementId = @ElementId;

    COMMIT TRAN;

    SELECT ElementId, SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson, CreatedAt, UpdatedAt
    FROM dbo.SlideElements
    WHERE ElementId = @ElementId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_DeleteSlideElement
    @ElementId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @SlideId INT;
    SELECT @SlideId = SlideId
    FROM dbo.SlideElements
    WHERE ElementId = @ElementId;

    DELETE FROM dbo.SlideElements
    WHERE ElementId = @ElementId;

    IF @SlideId IS NOT NULL
    BEGIN
        UPDATE dbo.Slides
        SET UpdatedAt = SYSUTCDATETIME()
        WHERE SlideId = @SlideId;

        UPDATE p
        SET p.UpdatedAt = SYSUTCDATETIME()
        FROM dbo.Presentations p
        INNER JOIN dbo.Slides s ON s.PresentationId = p.PresentationId
        WHERE s.SlideId = @SlideId;
    END

    COMMIT TRAN;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_SaveSlideSnapshot
    @SlideId         INT,
    @BackgroundColor NVARCHAR(50),
    @TransitionType  NVARCHAR(50)  = N'fade',
    @ElementsJson    NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    UPDATE dbo.Slides
    SET BackgroundColor = @BackgroundColor,
        TransitionType  = ISNULL(@TransitionType, N'fade'),
        UpdatedAt       = SYSUTCDATETIME()
    WHERE SlideId = @SlideId;

    DELETE FROM dbo.SlideElements
    WHERE SlideId = @SlideId;

    INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson)
    SELECT
        @SlideId,
        j.elementType,
        j.content,
        j.posX,
        j.posY,
        j.width,
        j.height,
        j.zIndex,
        j.styleJson
    FROM OPENJSON(@ElementsJson)
    WITH (
        elementType NVARCHAR(20)  '$.elementType',
        content     NVARCHAR(MAX) '$.content',
        posX        FLOAT         '$.posX',
        posY        FLOAT         '$.posY',
        width       FLOAT         '$.width',
        height      FLOAT         '$.height',
        zIndex      INT           '$.zIndex',
        styleJson   NVARCHAR(MAX) '$.styleJson'
    ) j;

    UPDATE p
    SET p.UpdatedAt = SYSUTCDATETIME()
    FROM dbo.Presentations p
    INNER JOIN dbo.Slides s ON s.PresentationId = p.PresentationId
    WHERE s.SlideId = @SlideId;

    COMMIT TRAN;

    SELECT ElementId, SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson, CreatedAt, UpdatedAt
    FROM dbo.SlideElements
    WHERE SlideId = @SlideId
    ORDER BY ZIndex ASC, ElementId ASC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_ImportPresentationJson
    @PresentationJson NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @Title NVARCHAR(200) = ISNULL(JSON_VALUE(@PresentationJson, '$.title'), N'Imported Presentation');
    DECLARE @Description NVARCHAR(500) = JSON_VALUE(@PresentationJson, '$.description');

    INSERT INTO dbo.Presentations (Title, Description)
    VALUES (@Title, @Description);

    DECLARE @PresentationId INT = SCOPE_IDENTITY();

    DECLARE @SlideOrder INT = 0;
    DECLARE @SlideJson NVARCHAR(MAX);

    DECLARE slide_cursor CURSOR LOCAL FAST_FORWARD FOR
        SELECT [value]
        FROM OPENJSON(@PresentationJson, '$.slides');

    OPEN slide_cursor;
    FETCH NEXT FROM slide_cursor INTO @SlideJson;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @SlideOrder = @SlideOrder + 1;

        INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType)
        VALUES
        (
            @PresentationId,
            ISNULL(TRY_CAST(JSON_VALUE(@SlideJson, '$.slideOrder') AS INT), @SlideOrder),
            JSON_VALUE(@SlideJson, '$.title'),
            ISNULL(JSON_VALUE(@SlideJson, '$.backgroundColor'), N'#ffffff'),
            ISNULL(JSON_VALUE(@SlideJson, '$.transitionType'), N'fade')
        );

        DECLARE @NewSlideId INT = SCOPE_IDENTITY();

        INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson)
        SELECT
            @NewSlideId,
            ISNULL(j.elementType, N'text'),
            j.content,
            ISNULL(j.posX, 80),
            ISNULL(j.posY, 80),
            ISNULL(j.width, 300),
            ISNULL(j.height, 120),
            ISNULL(j.zIndex, 1),
            j.styleJson
        FROM OPENJSON(@SlideJson, '$.elements')
        WITH (
            elementType NVARCHAR(20)  '$.elementType',
            content     NVARCHAR(MAX) '$.content',
            posX        FLOAT         '$.posX',
            posY        FLOAT         '$.posY',
            width       FLOAT         '$.width',
            height      FLOAT         '$.height',
            zIndex      INT           '$.zIndex',
            styleJson   NVARCHAR(MAX) '$.styleJson'
        ) j;

        FETCH NEXT FROM slide_cursor INTO @SlideJson;
    END

    CLOSE slide_cursor;
    DEALLOCATE slide_cursor;

    IF @SlideOrder = 0
    BEGIN
        INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType)
        VALUES (@PresentationId, 1, N'Slide 1', N'#ffffff', N'fade');
    END

    COMMIT TRAN;

    SELECT @PresentationId AS PresentationId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_DuplicateSlide
    @SlideId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @PresentationId INT;
    DECLARE @SourceOrder INT;
    DECLARE @Title NVARCHAR(200);
    DECLARE @BackgroundColor NVARCHAR(50);
    DECLARE @TransitionType NVARCHAR(50);

    SELECT
        @PresentationId = PresentationId,
        @SourceOrder = SlideOrder,
        @Title = Title,
        @BackgroundColor = BackgroundColor,
        @TransitionType = TransitionType
    FROM dbo.Slides
    WHERE SlideId = @SlideId;

    IF @PresentationId IS NOT NULL
    BEGIN
        UPDATE dbo.Slides
        SET SlideOrder = SlideOrder + 1,
            UpdatedAt  = SYSUTCDATETIME()
        WHERE PresentationId = @PresentationId
          AND SlideOrder > @SourceOrder;

        INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType)
        VALUES (@PresentationId, @SourceOrder + 1, CONCAT(ISNULL(@Title, N'Slide'), N' (Copy)'), @BackgroundColor, @TransitionType);

        DECLARE @NewSlideId INT = SCOPE_IDENTITY();

        INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson)
        SELECT @NewSlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson
        FROM dbo.SlideElements
        WHERE SlideId = @SlideId;

        UPDATE dbo.Presentations
        SET UpdatedAt = SYSUTCDATETIME()
        WHERE PresentationId = @PresentationId;

        COMMIT TRAN;

        SELECT SlideId, PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, CreatedAt, UpdatedAt
        FROM dbo.Slides
        WHERE SlideId = @NewSlideId;
        RETURN;
    END

    COMMIT TRAN;
END
GO

-- ============================================================================
-- 3. SEED SAMPLE DATA (if empty)
-- ============================================================================

IF NOT EXISTS (SELECT 1 FROM dbo.Presentations)
BEGIN
    DECLARE @SeedOutput TABLE (PresentationId INT);
    INSERT INTO @SeedOutput (PresentationId)
    EXEC dbo.sp_CreatePresentation
        @Title       = N'Product Launch Deck',
        @Description = N'Starter 16:9 presentation with interactive slide elements';

    DECLARE @NewPresId INT = (SELECT TOP 1 PresentationId FROM @SeedOutput);

    DECLARE @Slide2 TABLE
    (
        SlideId INT, PresentationId INT, SlideOrder INT, Title NVARCHAR(200),
        BackgroundColor NVARCHAR(50), TransitionType NVARCHAR(50),
        CreatedAt DATETIME2, UpdatedAt DATETIME2
    );

    INSERT INTO @Slide2
    EXEC dbo.sp_AddSlide
        @PresentationId  = @NewPresId,
        @Title           = N'Slide 2',
        @BackgroundColor = N'#f8fafc';

    DECLARE @Slide2Id INT = (SELECT TOP 1 SlideId FROM @Slide2);

    EXEC dbo.sp_AddSlideElement
        @SlideId     = @Slide2Id,
        @ElementType = N'text',
        @Content     = N'Key Highlights & Visuals',
        @PosX        = 70,
        @PosY        = 50,
        @Width       = 820,
        @Height      = 70,
        @ZIndex      = 1,
        @StyleJson   = N'{"fontFamily":"Inter, Segoe UI, sans-serif","fontSize":36,"fontWeight":"700","fontStyle":"normal","textAlign":"left","color":"#0f172a","backgroundColor":"transparent","borderRadius":8,"opacity":1,"shadow":"none","animation":"fadeIn"}';

    DECLARE @Slide2Bullets NVARCHAR(MAX) = CONCAT(
        NCHAR(8226), N' Drag and drop elements freely on the 16:9 canvas', NCHAR(10),
        NCHAR(8226), N' Reorder slide thumbnails on the left sidebar', NCHAR(10),
        NCHAR(8226), N' Customize typography, shadows, and animations on the right'
    );

    EXEC dbo.sp_AddSlideElement
        @SlideId     = @Slide2Id,
        @ElementType = N'text',
        @Content     = @Slide2Bullets,
        @PosX        = 70,
        @PosY        = 150,
        @Width       = 820,
        @Height      = 220,
        @ZIndex      = 2,
        @StyleJson   = N'{"fontFamily":"Inter, Segoe UI, sans-serif","fontSize":22,"fontWeight":"400","fontStyle":"normal","textAlign":"left","color":"#334155","backgroundColor":"#ffffff","borderRadius":12,"opacity":1,"shadow":"md","animation":"slideUp"}';
END
GO

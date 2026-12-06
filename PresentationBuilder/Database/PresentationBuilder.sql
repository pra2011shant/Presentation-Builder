-- ============================================================================
-- PresentationBuilder Database Schema, Audit Columns & Stored Procedures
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
-- 1. TABLES (with IpAddress, IsDeleted, Remark, LastUpdate, DeletedBy)
-- ============================================================================

IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users
    (
        UserId       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
        Username     NVARCHAR(100)     NOT NULL CONSTRAINT UQ_Users_Username UNIQUE,
        FullName     NVARCHAR(150)     NOT NULL,
        PasswordHash NVARCHAR(256)     NOT NULL,
        Role         NVARCHAR(20)      NOT NULL CONSTRAINT CK_Users_Role CHECK (Role IN (N'Admin', N'User')),
        IsActive     BIT               NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT 1,
        CreatedAt    DATETIME2         NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT SYSUTCDATETIME(),
        IpAddress    NVARCHAR(64)      NULL,
        IsDeleted    BIT               NOT NULL CONSTRAINT DF_Users_IsDeleted DEFAULT 0,
        Remark       NVARCHAR(500)     NULL,
        LastUpdate   DATETIME2         NOT NULL CONSTRAINT DF_Users_LastUpdate DEFAULT SYSUTCDATETIME(),
        DeletedBy    NVARCHAR(100)     NULL
    );
END
GO

IF OBJECT_ID(N'dbo.Presentations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Presentations
    (
        PresentationId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Presentations PRIMARY KEY,
        Title          NVARCHAR(200)     NOT NULL,
        Description    NVARCHAR(500)     NULL,
        CreatedAt      DATETIME2         NOT NULL CONSTRAINT DF_Presentations_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt      DATETIME2         NOT NULL CONSTRAINT DF_Presentations_UpdatedAt DEFAULT SYSUTCDATETIME(),
        IpAddress      NVARCHAR(64)      NULL,
        IsDeleted      BIT               NOT NULL CONSTRAINT DF_Presentations_IsDeleted DEFAULT 0,
        Remark         NVARCHAR(500)     NULL,
        LastUpdate     DATETIME2         NOT NULL CONSTRAINT DF_Presentations_LastUpdate DEFAULT SYSUTCDATETIME(),
        DeletedBy      NVARCHAR(100)     NULL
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
        IpAddress       NVARCHAR(64)      NULL,
        IsDeleted       BIT               NOT NULL CONSTRAINT DF_Slides_IsDeleted DEFAULT 0,
        Remark          NVARCHAR(500)     NULL,
        LastUpdate      DATETIME2         NOT NULL CONSTRAINT DF_Slides_LastUpdate DEFAULT SYSUTCDATETIME(),
        DeletedBy       NVARCHAR(100)     NULL,
        CONSTRAINT FK_Slides_Presentations FOREIGN KEY (PresentationId)
            REFERENCES dbo.Presentations(PresentationId) ON DELETE CASCADE
    );

    CREATE NONCLUSTERED INDEX IX_Slides_PresentationOrder
        ON dbo.Slides (PresentationId, IsDeleted, SlideOrder);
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
        IpAddress   NVARCHAR(64)      NULL,
        IsDeleted   BIT               NOT NULL CONSTRAINT DF_SlideElements_IsDeleted DEFAULT 0,
        Remark      NVARCHAR(500)     NULL,
        LastUpdate  DATETIME2         NOT NULL CONSTRAINT DF_SlideElements_LastUpdate DEFAULT SYSUTCDATETIME(),
        DeletedBy   NVARCHAR(100)     NULL,
        CONSTRAINT FK_SlideElements_Slides FOREIGN KEY (SlideId)
            REFERENCES dbo.Slides(SlideId) ON DELETE CASCADE,
        CONSTRAINT CK_SlideElements_ElementType CHECK (ElementType IN (N'text', N'image', N'video'))
    );

    CREATE NONCLUSTERED INDEX IX_SlideElements_SlideZIndex
        ON dbo.SlideElements (SlideId, IsDeleted, ZIndex, ElementId);
END
GO

IF OBJECT_ID(N'dbo.AppMenus', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AppMenus
    (
        MenuId       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppMenus PRIMARY KEY,
        MenuKey      NVARCHAR(50)      NOT NULL CONSTRAINT UQ_AppMenus_MenuKey UNIQUE,
        Title        NVARCHAR(100)     NOT NULL,
        RoutePath    NVARCHAR(200)     NOT NULL,
        IconName     NVARCHAR(50)      NOT NULL,
        DisplayOrder INT               NOT NULL,
        IsPlayButton BIT               NOT NULL CONSTRAINT DF_AppMenus_IsPlayButton DEFAULT 0,
        RequiredRole NVARCHAR(20)      NULL,
        IsActive     BIT               NOT NULL CONSTRAINT DF_AppMenus_IsActive DEFAULT 1,
        IpAddress    NVARCHAR(64)      NULL,
        IsDeleted    BIT               NOT NULL CONSTRAINT DF_AppMenus_IsDeleted DEFAULT 0,
        Remark       NVARCHAR(500)     NULL,
        LastUpdate   DATETIME2         NOT NULL CONSTRAINT DF_AppMenus_LastUpdate DEFAULT SYSUTCDATETIME(),
        DeletedBy    NVARCHAR(100)     NULL
    );
END
GO

IF OBJECT_ID(N'dbo.EditorOptions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EditorOptions
    (
        OptionId     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EditorOptions PRIMARY KEY,
        Category     NVARCHAR(50)      NOT NULL,
        OptionValue  NVARCHAR(200)     NOT NULL,
        OptionLabel  NVARCHAR(200)     NOT NULL,
        DisplayOrder INT               NOT NULL,
        IsDefault    BIT               NOT NULL CONSTRAINT DF_EditorOptions_IsDefault DEFAULT 0,
        IsActive     BIT               NOT NULL CONSTRAINT DF_EditorOptions_IsActive DEFAULT 1,
        IpAddress    NVARCHAR(64)      NULL,
        IsDeleted    BIT               NOT NULL CONSTRAINT DF_EditorOptions_IsDeleted DEFAULT 0,
        Remark       NVARCHAR(500)     NULL,
        LastUpdate   DATETIME2         NOT NULL CONSTRAINT DF_EditorOptions_LastUpdate DEFAULT SYSUTCDATETIME(),
        DeletedBy    NVARCHAR(100)     NULL
    );

    CREATE NONCLUSTERED INDEX IX_EditorOptions_Category
        ON dbo.EditorOptions (Category, IsActive, IsDeleted, DisplayOrder);
END
GO

-- Ensure audit & role columns exist when upgrading an existing database
DECLARE @AuditTables TABLE (TableName SYSNAME);
INSERT INTO @AuditTables (TableName)
VALUES (N'Users'), (N'Presentations'), (N'Slides'), (N'SlideElements'), (N'AppMenus'), (N'EditorOptions');

DECLARE @tbl SYSNAME;
DECLARE tbl_cur CURSOR LOCAL FAST_FORWARD FOR SELECT TableName FROM @AuditTables;
OPEN tbl_cur;
FETCH NEXT FROM tbl_cur INTO @tbl;
WHILE @@FETCH_STATUS = 0
BEGIN
    IF COL_LENGTH(CONCAT(N'dbo.', @tbl), N'IpAddress') IS NULL
        EXEC(N'ALTER TABLE dbo.[' + @tbl + N'] ADD IpAddress NVARCHAR(64) NULL;');
    IF COL_LENGTH(CONCAT(N'dbo.', @tbl), N'IsDeleted') IS NULL
        EXEC(N'ALTER TABLE dbo.[' + @tbl + N'] ADD IsDeleted BIT NOT NULL CONSTRAINT DF_' + @tbl + N'_IsDeleted DEFAULT 0;');
    IF COL_LENGTH(CONCAT(N'dbo.', @tbl), N'Remark') IS NULL
        EXEC(N'ALTER TABLE dbo.[' + @tbl + N'] ADD Remark NVARCHAR(500) NULL;');
    IF COL_LENGTH(CONCAT(N'dbo.', @tbl), N'LastUpdate') IS NULL
        EXEC(N'ALTER TABLE dbo.[' + @tbl + N'] ADD LastUpdate DATETIME2 NOT NULL CONSTRAINT DF_' + @tbl + N'_LastUpdate DEFAULT SYSUTCDATETIME();');
    IF COL_LENGTH(CONCAT(N'dbo.', @tbl), N'DeletedBy') IS NULL
        EXEC(N'ALTER TABLE dbo.[' + @tbl + N'] ADD DeletedBy NVARCHAR(100) NULL;');

    FETCH NEXT FROM tbl_cur INTO @tbl;
END
CLOSE tbl_cur;
DEALLOCATE tbl_cur;
GO

IF COL_LENGTH(N'dbo.AppMenus', N'RequiredRole') IS NULL
BEGIN
    ALTER TABLE dbo.AppMenus ADD RequiredRole NVARCHAR(20) NULL;
END
GO

-- Idempotent Data Integrity Constraints
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Slides_TransitionType')
    ALTER TABLE dbo.Slides ADD CONSTRAINT CK_Slides_TransitionType CHECK (TransitionType IN (N'none', N'fade', N'slide', N'zoom'));
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Slides_SlideOrder')
    ALTER TABLE dbo.Slides ADD CONSTRAINT CK_Slides_SlideOrder CHECK (SlideOrder >= 1);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_SlideElements_Dimensions')
    ALTER TABLE dbo.SlideElements ADD CONSTRAINT CK_SlideElements_Dimensions CHECK (Width > 0 AND Height > 0);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_SlideElements_StyleJson')
    ALTER TABLE dbo.SlideElements ADD CONSTRAINT CK_SlideElements_StyleJson CHECK (StyleJson IS NULL OR ISJSON(StyleJson) = 1);
GO

-- ============================================================================
-- 2. STORED PROCEDURES
-- ============================================================================

CREATE OR ALTER PROCEDURE dbo.sp_AuthenticateUser
    @Username     NVARCHAR(100),
    @PasswordHash NVARCHAR(256),
    @IpAddress    NVARCHAR(64) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @UserId INT;
    SELECT @UserId = UserId
    FROM dbo.Users
    WHERE Username = @Username
      AND PasswordHash = @PasswordHash
      AND IsActive = 1
      AND IsDeleted = 0;

    IF @UserId IS NOT NULL
    BEGIN
        UPDATE dbo.Users
        SET IpAddress  = @IpAddress,
            LastUpdate = SYSUTCDATETIME(),
            Remark     = N'Successful login'
        WHERE UserId = @UserId;
    END

    SELECT UserId, Username, FullName, Role
    FROM dbo.Users
    WHERE UserId = @UserId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetAppMenus
    @Role NVARCHAR(20) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT MenuId, MenuKey, Title, RoutePath, IconName, DisplayOrder, IsPlayButton, RequiredRole
    FROM dbo.AppMenus
    WHERE IsActive = 1
      AND IsDeleted = 0
      AND (RequiredRole IS NULL OR RequiredRole = @Role)
    ORDER BY DisplayOrder ASC, MenuId ASC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetEditorConfig
AS
BEGIN
    SET NOCOUNT ON;

    SELECT OptionId, Category, OptionValue, OptionLabel, DisplayOrder, IsDefault
    FROM dbo.EditorOptions
    WHERE IsActive = 1
      AND IsDeleted = 0
    ORDER BY Category ASC, DisplayOrder ASC, OptionId ASC;
END
GO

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
        (SELECT COUNT(1) FROM dbo.Slides s WHERE s.PresentationId = p.PresentationId AND s.IsDeleted = 0) AS SlideCount,
        (SELECT COUNT(1)
         FROM dbo.SlideElements e
         INNER JOIN dbo.Slides s ON s.SlideId = e.SlideId
         WHERE s.PresentationId = p.PresentationId AND s.IsDeleted = 0 AND e.IsDeleted = 0) AS ElementCount,
        ISNULL((SELECT TOP 1 s.BackgroundColor
                FROM dbo.Slides s
                WHERE s.PresentationId = p.PresentationId AND s.IsDeleted = 0
                ORDER BY s.SlideOrder ASC, s.SlideId ASC), N'#ffffff') AS FirstSlideBgColor
    FROM dbo.Presentations p
    WHERE p.IsDeleted = 0
    ORDER BY p.UpdatedAt DESC, p.PresentationId DESC;

    ;WITH FirstSlides AS
    (
        SELECT
            PresentationId,
            SlideId,
            ROW_NUMBER() OVER (PARTITION BY PresentationId ORDER BY SlideOrder ASC, SlideId ASC) AS rn
        FROM dbo.Slides
        WHERE IsDeleted = 0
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
    INNER JOIN dbo.Presentations p ON p.PresentationId = fs.PresentationId
    WHERE fs.rn = 1
      AND p.IsDeleted = 0
      AND e.IsDeleted = 0
    ORDER BY fs.PresentationId, e.ZIndex ASC, e.ElementId ASC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetAdminDashboardData
AS
BEGIN
    SET NOCOUNT ON;

    -- 1. All Presentations (Active + Temporarily Deleted)
    SELECT
        p.PresentationId,
        p.Title,
        p.Description,
        p.CreatedAt,
        p.UpdatedAt,
        p.IsDeleted,
        (SELECT COUNT(1) FROM dbo.Slides s WHERE s.PresentationId = p.PresentationId AND s.IsDeleted = 0) AS SlideCount,
        (SELECT COUNT(1) FROM dbo.Slides s WHERE s.PresentationId = p.PresentationId AND s.IsDeleted = 1) AS DeletedSlideCount,
        (SELECT COUNT(1)
         FROM dbo.SlideElements e
         INNER JOIN dbo.Slides s ON s.SlideId = e.SlideId
         WHERE s.PresentationId = p.PresentationId AND e.IsDeleted = 0) AS ElementCount
    FROM dbo.Presentations p
    ORDER BY p.IsDeleted ASC, p.LastUpdate DESC, p.PresentationId DESC;

    -- 2. Individually Soft-Deleted Slides (on active presentations)
    SELECT
        s.SlideId,
        s.PresentationId,
        p.Title AS PresentationTitle,
        s.Title AS SlideTitle,
        s.BackgroundColor,
        s.UpdatedAt
    FROM dbo.Slides s
    INNER JOIN dbo.Presentations p ON p.PresentationId = s.PresentationId
    WHERE s.IsDeleted = 1
      AND p.IsDeleted = 0
    ORDER BY s.LastUpdate DESC;

    -- 3. Users Overview
    SELECT UserId, Username, FullName, Role, IsActive, CreatedAt
    FROM dbo.Users
    WHERE IsDeleted = 0
    ORDER BY Role ASC, Username ASC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_CreatePresentation
    @Title       NVARCHAR(200),
    @Description NVARCHAR(500) = NULL,
    @IpAddress   NVARCHAR(64)  = NULL,
    @Username    NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @Remark NVARCHAR(500) = CONCAT(N'Created by ', ISNULL(@Username, N'System'));

    INSERT INTO dbo.Presentations (Title, Description, IpAddress, IsDeleted, Remark, LastUpdate)
    VALUES (@Title, @Description, @IpAddress, 0, @Remark, SYSUTCDATETIME());

    DECLARE @PresentationId INT = SCOPE_IDENTITY();

    INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, IpAddress, IsDeleted, Remark, LastUpdate)
    VALUES (@PresentationId, 1, N'Title Slide', N'#ffffff', N'fade', @IpAddress, 0, @Remark, SYSUTCDATETIME());

    DECLARE @SlideId INT = SCOPE_IDENTITY();

    INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson, IpAddress, IsDeleted, Remark, LastUpdate)
    VALUES
    (
        @SlideId,
        N'text',
        @Title,
        90, 150, 780, 100, 1,
        N'{"fontFamily":"Inter, Segoe UI, sans-serif","fontSize":46,"fontWeight":"700","fontStyle":"normal","textAlign":"center","color":"#1e293b","backgroundColor":"transparent","borderRadius":8,"opacity":1,"shadow":"none","animation":"fadeIn"}',
        @IpAddress, 0, @Remark, SYSUTCDATETIME()
    ),
    (
        @SlideId,
        N'text',
        N'Click any element to drag, resize, or customize properties on the right.',
        140, 275, 680, 75, 2,
        N'{"fontFamily":"Inter, Segoe UI, sans-serif","fontSize":22,"fontWeight":"400","fontStyle":"normal","textAlign":"center","color":"#64748b","backgroundColor":"transparent","borderRadius":8,"opacity":1,"shadow":"none","animation":"slideUp"}',
        @IpAddress, 0, @Remark, SYSUTCDATETIME()
    );

    COMMIT TRAN;

    SELECT @PresentationId AS PresentationId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_GetPresentationById
    @PresentationId INT,
    @IncludeDeleted BIT = 0
AS
BEGIN
    SET NOCOUNT ON;

    SELECT PresentationId, Title, Description, CreatedAt, UpdatedAt
    FROM dbo.Presentations
    WHERE PresentationId = @PresentationId
      AND (@IncludeDeleted = 1 OR IsDeleted = 0);

    SELECT SlideId, PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, CreatedAt, UpdatedAt
    FROM dbo.Slides
    WHERE PresentationId = @PresentationId
      AND (@IncludeDeleted = 1 OR IsDeleted = 0)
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
      AND (@IncludeDeleted = 1 OR (s.IsDeleted = 0 AND e.IsDeleted = 0))
    ORDER BY s.SlideOrder ASC, e.ZIndex ASC, e.ElementId ASC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_UpdatePresentationTitle
    @PresentationId INT,
    @Title          NVARCHAR(200),
    @IpAddress      NVARCHAR(64)  = NULL,
    @Username       NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.Presentations
    SET Title      = @Title,
        UpdatedAt  = SYSUTCDATETIME(),
        LastUpdate = SYSUTCDATETIME(),
        IpAddress  = @IpAddress,
        Remark     = CONCAT(N'Title updated by ', ISNULL(@Username, N'User'))
    WHERE PresentationId = @PresentationId
      AND IsDeleted = 0;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_DeletePresentation
    @PresentationId INT,
    @DeletedBy      NVARCHAR(100) = NULL,
    @IpAddress      NVARCHAR(64)  = NULL,
    @IsPermanent    BIT           = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    IF @IsPermanent = 1
    BEGIN
        DELETE FROM dbo.Presentations
        WHERE PresentationId = @PresentationId;
    END
    ELSE
    BEGIN
        DECLARE @Remark NVARCHAR(500) = CONCAT(N'Temporary delete by ', ISNULL(@DeletedBy, N'User'));

        UPDATE dbo.Presentations
        SET IsDeleted  = 1,
            DeletedBy  = @DeletedBy,
            IpAddress  = @IpAddress,
            LastUpdate = SYSUTCDATETIME(),
            UpdatedAt  = SYSUTCDATETIME(),
            Remark     = @Remark
        WHERE PresentationId = @PresentationId;

        UPDATE dbo.Slides
        SET IsDeleted  = 1,
            DeletedBy  = @DeletedBy,
            IpAddress  = @IpAddress,
            LastUpdate = SYSUTCDATETIME(),
            Remark     = @Remark
        WHERE PresentationId = @PresentationId
          AND IsDeleted = 0;

        UPDATE e
        SET e.IsDeleted  = 1,
            e.DeletedBy  = @DeletedBy,
            e.IpAddress  = @IpAddress,
            e.LastUpdate = SYSUTCDATETIME(),
            e.Remark     = @Remark
        FROM dbo.SlideElements e
        INNER JOIN dbo.Slides s ON s.SlideId = e.SlideId
        WHERE s.PresentationId = @PresentationId
          AND e.IsDeleted = 0;
    END

    COMMIT TRAN;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_RestorePresentation
    @PresentationId INT,
    @RestoredBy     NVARCHAR(100) = NULL,
    @IpAddress      NVARCHAR(64)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @Remark NVARCHAR(500) = CONCAT(N'Restored by ', ISNULL(@RestoredBy, N'Admin'));

    UPDATE dbo.Presentations
    SET IsDeleted  = 0,
        DeletedBy  = NULL,
        IpAddress  = @IpAddress,
        LastUpdate = SYSUTCDATETIME(),
        UpdatedAt  = SYSUTCDATETIME(),
        Remark     = @Remark
    WHERE PresentationId = @PresentationId;

    UPDATE dbo.Slides
    SET IsDeleted  = 0,
        DeletedBy  = NULL,
        IpAddress  = @IpAddress,
        LastUpdate = SYSUTCDATETIME(),
        Remark     = @Remark
    WHERE PresentationId = @PresentationId;

    UPDATE e
    SET e.IsDeleted  = 0,
        e.DeletedBy  = NULL,
        e.IpAddress  = @IpAddress,
        e.LastUpdate = SYSUTCDATETIME(),
        e.Remark     = @Remark
    FROM dbo.SlideElements e
    INNER JOIN dbo.Slides s ON s.SlideId = e.SlideId
    WHERE s.PresentationId = @PresentationId;

    COMMIT TRAN;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_AddSlide
    @PresentationId  INT,
    @Title           NVARCHAR(200) = NULL,
    @BackgroundColor NVARCHAR(50)  = N'#ffffff',
    @IpAddress       NVARCHAR(64)  = NULL,
    @Username        NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @NextOrder INT;
    SELECT @NextOrder = ISNULL(MAX(SlideOrder), 0) + 1
    FROM dbo.Slides
    WHERE PresentationId = @PresentationId
      AND IsDeleted = 0;

    DECLARE @Remark NVARCHAR(500) = CONCAT(N'Slide added by ', ISNULL(@Username, N'User'));

    INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, IpAddress, IsDeleted, Remark, LastUpdate)
    VALUES (@PresentationId, @NextOrder, ISNULL(@Title, CONCAT(N'Slide ', @NextOrder)), ISNULL(@BackgroundColor, N'#ffffff'), N'fade', @IpAddress, 0, @Remark, SYSUTCDATETIME());

    DECLARE @SlideId INT = SCOPE_IDENTITY();

    UPDATE dbo.Presentations
    SET UpdatedAt  = SYSUTCDATETIME(),
        LastUpdate = SYSUTCDATETIME(),
        IpAddress  = @IpAddress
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
    @TransitionType  NVARCHAR(50)  = N'fade',
    @IpAddress       NVARCHAR(64)  = NULL,
    @Username        NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    UPDATE dbo.Slides
    SET Title           = COALESCE(@Title, Title),
        BackgroundColor = @BackgroundColor,
        TransitionType  = ISNULL(@TransitionType, N'fade'),
        UpdatedAt       = SYSUTCDATETIME(),
        LastUpdate      = SYSUTCDATETIME(),
        IpAddress       = @IpAddress,
        Remark          = CONCAT(N'Slide updated by ', ISNULL(@Username, N'User'))
    WHERE SlideId = @SlideId
      AND IsDeleted = 0;

    UPDATE p
    SET p.UpdatedAt  = SYSUTCDATETIME(),
        p.LastUpdate = SYSUTCDATETIME(),
        p.IpAddress  = @IpAddress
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
    @SlideId     INT,
    @DeletedBy   NVARCHAR(100) = NULL,
    @IpAddress   NVARCHAR(64)  = NULL,
    @IsPermanent BIT           = 0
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
        IF @IsPermanent = 1
        BEGIN
            DELETE FROM dbo.Slides WHERE SlideId = @SlideId;
        END
        ELSE
        BEGIN
            DECLARE @Remark NVARCHAR(500) = CONCAT(N'Slide temporary deleted by ', ISNULL(@DeletedBy, N'User'));

            UPDATE dbo.Slides
            SET IsDeleted  = 1,
                DeletedBy  = @DeletedBy,
                IpAddress  = @IpAddress,
                LastUpdate = SYSUTCDATETIME(),
                UpdatedAt  = SYSUTCDATETIME(),
                Remark     = @Remark
            WHERE SlideId = @SlideId;

            UPDATE dbo.SlideElements
            SET IsDeleted  = 1,
                DeletedBy  = @DeletedBy,
                IpAddress  = @IpAddress,
                LastUpdate = SYSUTCDATETIME(),
                Remark     = @Remark
            WHERE SlideId = @SlideId
              AND IsDeleted = 0;
        END

        ;WITH Ordered AS
        (
            SELECT SlideId, ROW_NUMBER() OVER (ORDER BY SlideOrder ASC, SlideId ASC) AS NewOrder
            FROM dbo.Slides
            WHERE PresentationId = @PresentationId
              AND IsDeleted = 0
        )
        UPDATE s
        SET s.SlideOrder = o.NewOrder,
            s.UpdatedAt  = SYSUTCDATETIME()
        FROM dbo.Slides s
        INNER JOIN Ordered o ON o.SlideId = s.SlideId;

        UPDATE dbo.Presentations
        SET UpdatedAt  = SYSUTCDATETIME(),
            LastUpdate = SYSUTCDATETIME(),
            IpAddress  = @IpAddress
        WHERE PresentationId = @PresentationId;
    END

    COMMIT TRAN;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_RestoreSlide
    @SlideId    INT,
    @RestoredBy NVARCHAR(100) = NULL,
    @IpAddress  NVARCHAR(64)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @PresentationId INT;
    SELECT @PresentationId = PresentationId FROM dbo.Slides WHERE SlideId = @SlideId;

    IF @PresentationId IS NOT NULL
    BEGIN
        DECLARE @NextOrder INT;
        SELECT @NextOrder = ISNULL(MAX(SlideOrder), 0) + 1
        FROM dbo.Slides
        WHERE PresentationId = @PresentationId AND IsDeleted = 0;

        DECLARE @Remark NVARCHAR(500) = CONCAT(N'Slide restored by ', ISNULL(@RestoredBy, N'Admin'));

        UPDATE dbo.Slides
        SET IsDeleted  = 0,
            DeletedBy  = NULL,
            SlideOrder = @NextOrder,
            IpAddress  = @IpAddress,
            LastUpdate = SYSUTCDATETIME(),
            UpdatedAt  = SYSUTCDATETIME(),
            Remark     = @Remark
        WHERE SlideId = @SlideId;

        UPDATE dbo.SlideElements
        SET IsDeleted  = 0,
            DeletedBy  = NULL,
            IpAddress  = @IpAddress,
            LastUpdate = SYSUTCDATETIME(),
            Remark     = @Remark
        WHERE SlideId = @SlideId;

        UPDATE dbo.Presentations
        SET UpdatedAt  = SYSUTCDATETIME(),
            LastUpdate = SYSUTCDATETIME(),
            IpAddress  = @IpAddress
        WHERE PresentationId = @PresentationId;
    END

    COMMIT TRAN;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_ReorderSlides
    @PresentationId INT,
    @SlideOrderJson NVARCHAR(MAX),
    @IpAddress      NVARCHAR(64)  = NULL,
    @Username       NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    UPDATE s
    SET s.SlideOrder = j.slideOrder,
        s.UpdatedAt  = SYSUTCDATETIME(),
        s.LastUpdate = SYSUTCDATETIME(),
        s.IpAddress  = @IpAddress,
        s.Remark     = CONCAT(N'Reordered by ', ISNULL(@Username, N'User'))
    FROM dbo.Slides s
    INNER JOIN OPENJSON(@SlideOrderJson)
        WITH (
            slideId    INT '$.slideId',
            slideOrder INT '$.slideOrder'
        ) j ON j.slideId = s.SlideId
    WHERE s.PresentationId = @PresentationId
      AND s.IsDeleted = 0;

    UPDATE dbo.Presentations
    SET UpdatedAt  = SYSUTCDATETIME(),
        LastUpdate = SYSUTCDATETIME(),
        IpAddress  = @IpAddress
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
    @StyleJson   NVARCHAR(MAX) = NULL,
    @IpAddress   NVARCHAR(64)  = NULL,
    @Username    NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @Remark NVARCHAR(500) = CONCAT(N'Element added by ', ISNULL(@Username, N'User'));

    INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson, IpAddress, IsDeleted, Remark, LastUpdate)
    VALUES (@SlideId, @ElementType, @Content, @PosX, @PosY, @Width, @Height, @ZIndex, @StyleJson, @IpAddress, 0, @Remark, SYSUTCDATETIME());

    DECLARE @ElementId INT = SCOPE_IDENTITY();

    UPDATE dbo.Slides
    SET UpdatedAt  = SYSUTCDATETIME(),
        LastUpdate = SYSUTCDATETIME(),
        IpAddress  = @IpAddress
    WHERE SlideId = @SlideId;

    UPDATE p
    SET p.UpdatedAt  = SYSUTCDATETIME(),
        p.LastUpdate = SYSUTCDATETIME(),
        p.IpAddress  = @IpAddress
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
    @StyleJson NVARCHAR(MAX) = NULL,
    @IpAddress NVARCHAR(64)  = NULL,
    @Username  NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    UPDATE dbo.SlideElements
    SET Content    = @Content,
        PosX       = @PosX,
        PosY       = @PosY,
        Width      = @Width,
        Height     = @Height,
        ZIndex     = @ZIndex,
        StyleJson  = @StyleJson,
        UpdatedAt  = SYSUTCDATETIME(),
        LastUpdate = SYSUTCDATETIME(),
        IpAddress  = @IpAddress,
        Remark     = CONCAT(N'Element updated by ', ISNULL(@Username, N'User'))
    WHERE ElementId = @ElementId
      AND IsDeleted = 0;

    UPDATE s
    SET s.UpdatedAt  = SYSUTCDATETIME(),
        s.LastUpdate = SYSUTCDATETIME(),
        s.IpAddress  = @IpAddress
    FROM dbo.Slides s
    INNER JOIN dbo.SlideElements e ON e.SlideId = s.SlideId
    WHERE e.ElementId = @ElementId;

    UPDATE p
    SET p.UpdatedAt  = SYSUTCDATETIME(),
        p.LastUpdate = SYSUTCDATETIME(),
        p.IpAddress  = @IpAddress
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
    @ElementId   INT,
    @DeletedBy   NVARCHAR(100) = NULL,
    @IpAddress   NVARCHAR(64)  = NULL,
    @IsPermanent BIT           = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @SlideId INT;
    SELECT @SlideId = SlideId FROM dbo.SlideElements WHERE ElementId = @ElementId;

    IF @IsPermanent = 1
    BEGIN
        DELETE FROM dbo.SlideElements WHERE ElementId = @ElementId;
    END
    ELSE
    BEGIN
        UPDATE dbo.SlideElements
        SET IsDeleted  = 1,
            DeletedBy  = @DeletedBy,
            IpAddress  = @IpAddress,
            LastUpdate = SYSUTCDATETIME(),
            UpdatedAt  = SYSUTCDATETIME(),
            Remark     = CONCAT(N'Element temporary deleted by ', ISNULL(@DeletedBy, N'User'))
        WHERE ElementId = @ElementId;
    END

    IF @SlideId IS NOT NULL
    BEGIN
        UPDATE dbo.Slides
        SET UpdatedAt  = SYSUTCDATETIME(),
            LastUpdate = SYSUTCDATETIME(),
            IpAddress  = @IpAddress
        WHERE SlideId = @SlideId;

        UPDATE p
        SET p.UpdatedAt  = SYSUTCDATETIME(),
            p.LastUpdate = SYSUTCDATETIME(),
            p.IpAddress  = @IpAddress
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
    @ElementsJson    NVARCHAR(MAX),
    @IpAddress       NVARCHAR(64)  = NULL,
    @Username        NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @Remark NVARCHAR(500) = CONCAT(N'Snapshot saved by ', ISNULL(@Username, N'User'));

    UPDATE dbo.Slides
    SET BackgroundColor = @BackgroundColor,
        TransitionType  = ISNULL(@TransitionType, N'fade'),
        UpdatedAt       = SYSUTCDATETIME(),
        LastUpdate      = SYSUTCDATETIME(),
        IpAddress       = @IpAddress,
        Remark          = @Remark
    WHERE SlideId = @SlideId;

    DELETE FROM dbo.SlideElements
    WHERE SlideId = @SlideId
      AND IsDeleted = 0;

    INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson, IpAddress, IsDeleted, Remark, LastUpdate)
    SELECT
        @SlideId,
        j.elementType,
        j.content,
        j.posX,
        j.posY,
        j.width,
        j.height,
        j.zIndex,
        j.styleJson,
        @IpAddress,
        0,
        @Remark,
        SYSUTCDATETIME()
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
    SET p.UpdatedAt  = SYSUTCDATETIME(),
        p.LastUpdate = SYSUTCDATETIME(),
        p.IpAddress  = @IpAddress
    FROM dbo.Presentations p
    INNER JOIN dbo.Slides s ON s.PresentationId = p.PresentationId
    WHERE s.SlideId = @SlideId;

    COMMIT TRAN;

    SELECT ElementId, SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson, CreatedAt, UpdatedAt
    FROM dbo.SlideElements
    WHERE SlideId = @SlideId
      AND IsDeleted = 0
    ORDER BY ZIndex ASC, ElementId ASC;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_ImportPresentationJson
    @PresentationJson NVARCHAR(MAX),
    @IpAddress        NVARCHAR(64)  = NULL,
    @Username         NVARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRAN;

    DECLARE @Title NVARCHAR(200) = ISNULL(JSON_VALUE(@PresentationJson, '$.title'), N'Imported Presentation');
    DECLARE @Description NVARCHAR(500) = JSON_VALUE(@PresentationJson, '$.description');
    DECLARE @Remark NVARCHAR(500) = CONCAT(N'Imported JSON by ', ISNULL(@Username, N'User'));

    INSERT INTO dbo.Presentations (Title, Description, IpAddress, IsDeleted, Remark, LastUpdate)
    VALUES (@Title, @Description, @IpAddress, 0, @Remark, SYSUTCDATETIME());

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

        INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, IpAddress, IsDeleted, Remark, LastUpdate)
        VALUES
        (
            @PresentationId,
            ISNULL(TRY_CAST(JSON_VALUE(@SlideJson, '$.slideOrder') AS INT), @SlideOrder),
            JSON_VALUE(@SlideJson, '$.title'),
            ISNULL(JSON_VALUE(@SlideJson, '$.backgroundColor'), N'#ffffff'),
            ISNULL(JSON_VALUE(@SlideJson, '$.transitionType'), N'fade'),
            @IpAddress, 0, @Remark, SYSUTCDATETIME()
        );

        DECLARE @NewSlideId INT = SCOPE_IDENTITY();

        INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson, IpAddress, IsDeleted, Remark, LastUpdate)
        SELECT
            @NewSlideId,
            ISNULL(j.elementType, N'text'),
            j.content,
            ISNULL(j.posX, 80),
            ISNULL(j.posY, 80),
            ISNULL(j.width, 300),
            ISNULL(j.height, 120),
            ISNULL(j.zIndex, 1),
            j.styleJson,
            @IpAddress, 0, @Remark, SYSUTCDATETIME()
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
        INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, IpAddress, IsDeleted, Remark, LastUpdate)
        VALUES (@PresentationId, 1, N'Slide 1', N'#ffffff', N'fade', @IpAddress, 0, @Remark, SYSUTCDATETIME());
    END

    COMMIT TRAN;

    SELECT @PresentationId AS PresentationId;
END
GO

CREATE OR ALTER PROCEDURE dbo.sp_DuplicateSlide
    @SlideId   INT,
    @IpAddress NVARCHAR(64)  = NULL,
    @Username  NVARCHAR(100) = NULL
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
    WHERE SlideId = @SlideId
      AND IsDeleted = 0;

    IF @PresentationId IS NOT NULL
    BEGIN
        UPDATE dbo.Slides
        SET SlideOrder = SlideOrder + 1,
            UpdatedAt  = SYSUTCDATETIME(),
            LastUpdate = SYSUTCDATETIME(),
            IpAddress  = @IpAddress
        WHERE PresentationId = @PresentationId
          AND IsDeleted = 0
          AND SlideOrder > @SourceOrder;

        DECLARE @Remark NVARCHAR(500) = CONCAT(N'Duplicated by ', ISNULL(@Username, N'User'));

        INSERT INTO dbo.Slides (PresentationId, SlideOrder, Title, BackgroundColor, TransitionType, IpAddress, IsDeleted, Remark, LastUpdate)
        VALUES (@PresentationId, @SourceOrder + 1, CONCAT(ISNULL(@Title, N'Slide'), N' (Copy)'), @BackgroundColor, @TransitionType, @IpAddress, 0, @Remark, SYSUTCDATETIME());

        DECLARE @NewSlideId INT = SCOPE_IDENTITY();

        INSERT INTO dbo.SlideElements (SlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson, IpAddress, IsDeleted, Remark, LastUpdate)
        SELECT @NewSlideId, ElementType, Content, PosX, PosY, Width, Height, ZIndex, StyleJson, @IpAddress, 0, @Remark, SYSUTCDATETIME()
        FROM dbo.SlideElements
        WHERE SlideId = @SlideId
          AND IsDeleted = 0;

        UPDATE dbo.Presentations
        SET UpdatedAt  = SYSUTCDATETIME(),
            LastUpdate = SYSUTCDATETIME(),
            IpAddress  = @IpAddress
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
-- 3. SEED USERS, MENUS, EDITOR OPTIONS & DUMMY PRESENTATIONS
-- ============================================================================

IF NOT EXISTS (SELECT 1 FROM dbo.Users WHERE Username = N'admin')
BEGIN
    INSERT INTO dbo.Users (Username, FullName, PasswordHash, Role, IpAddress, IsDeleted, Remark)
    VALUES
        (
            N'admin',
            N'System Administrator',
            LOWER(CONVERT(VARCHAR(64), HASHBYTES('SHA2_256', 'Admin@123'), 2)),
            N'Admin',
            N'127.0.0.1',
            0,
            N'Seeded Admin account'
        ),
        (
            N'user',
            N'Standard User',
            LOWER(CONVERT(VARCHAR(64), HASHBYTES('SHA2_256', 'User@123'), 2)),
            N'User',
            N'127.0.0.1',
            0,
            N'Seeded User account'
        );
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.AppMenus WHERE MenuKey = N'admin')
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.AppMenus)
    BEGIN
        INSERT INTO dbo.AppMenus (MenuKey, Title, RoutePath, IconName, DisplayOrder, IsPlayButton, RequiredRole, Remark)
        VALUES
            (N'dashboard', N'Dashboard',     N'/',            N'grid',   1, 0, NULL,     N'Seeded menu'),
            (N'editor',    N'Slide Studio',  N'/Home/Editor', N'edit',   2, 0, NULL,     N'Seeded menu'),
            (N'watch',     N'Play Web View', N'/Home/Watch',  N'play',   3, 1, NULL,     N'Seeded menu'),
            (N'admin',     N'Admin Panel',   N'/Admin',       N'shield', 4, 0, N'Admin', N'Seeded admin menu');
    END
    ELSE
    BEGIN
        INSERT INTO dbo.AppMenus (MenuKey, Title, RoutePath, IconName, DisplayOrder, IsPlayButton, RequiredRole, Remark)
        VALUES (N'admin', N'Admin Panel', N'/Admin', N'shield', 4, 0, N'Admin', N'Added admin menu');
    END
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.EditorOptions)
BEGIN
    INSERT INTO dbo.EditorOptions (Category, OptionValue, OptionLabel, DisplayOrder, IsDefault, Remark)
    VALUES
        (N'fontFamily', N'Inter, Segoe UI, sans-serif',          N'Inter (Modern Sans)',     1, 1, N'Seeded option'),
        (N'fontFamily', N'Playfair Display, Georgia, serif',     N'Playfair Display (Serif)', 2, 0, N'Seeded option'),
        (N'fontFamily', N'Roboto Mono, Consolas, monospace',     N'Roboto Mono (Monospace)', 3, 0, N'Seeded option'),
        (N'fontFamily', N'Segoe UI, Arial, sans-serif',          N'Segoe UI',                4, 0, N'Seeded option'),
        (N'transition', N'fade',  N'Transition: Fade',  1, 1, N'Seeded option'),
        (N'transition', N'slide', N'Transition: Slide', 2, 0, N'Seeded option'),
        (N'transition', N'zoom',  N'Transition: Zoom',  3, 0, N'Seeded option'),
        (N'transition', N'none',  N'Transition: None',  4, 0, N'Seeded option'),
        (N'shadow', N'none', N'None',   1, 1, N'Seeded option'),
        (N'shadow', N'sm',   N'Soft',   2, 0, N'Seeded option'),
        (N'shadow', N'md',   N'Medium', 3, 0, N'Seeded option'),
        (N'shadow', N'lg',   N'Strong', 4, 0, N'Seeded option'),
        (N'animation', N'none',      N'None',       1, 0, N'Seeded option'),
        (N'animation', N'fadeIn',    N'Fade In',    2, 1, N'Seeded option'),
        (N'animation', N'slideUp',   N'Slide Up',   3, 0, N'Seeded option'),
        (N'animation', N'slideLeft', N'Slide Left', 4, 0, N'Seeded option'),
        (N'animation', N'zoomIn',    N'Zoom In',    5, 0, N'Seeded option'),
        (N'objectFit', N'cover',   N'Cover (Fill Box)',    1, 1, N'Seeded option'),
        (N'objectFit', N'contain', N'Contain (Fit Inside)', 2, 0, N'Seeded option'),
        (N'videoPlayMode', N'click', N'Click to Play',        1, 1, N'Seeded option'),
        (N'videoPlayMode', N'auto',  N'Auto-Play (Slideshow)', 2, 0, N'Seeded option'),
        (N'starterText', N'Click to edit text', N'Default Text Box Label', 1, 1, N'Seeded option');
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Presentations)
BEGIN
    DECLARE @SeedOutput TABLE (PresentationId INT);
    INSERT INTO @SeedOutput (PresentationId)
    EXEC dbo.sp_CreatePresentation
        @Title       = N'Product Launch Deck',
        @Description = N'Starter 16:9 presentation with interactive slide elements',
        @IpAddress   = N'127.0.0.1',
        @Username    = N'admin';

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
        @BackgroundColor = N'#f8fafc',
        @IpAddress       = N'127.0.0.1',
        @Username        = N'admin';

    DECLARE @Slide2Id INT = (SELECT TOP 1 SlideId FROM @Slide2);

    EXEC dbo.sp_AddSlideElement
        @SlideId     = @Slide2Id,
        @ElementType = N'text',
        @Content     = N'Key Highlights & Visuals',
        @PosX        = 70, @PosY = 50, @Width = 820, @Height = 70, @ZIndex = 1,
        @StyleJson   = N'{"fontFamily":"Inter, Segoe UI, sans-serif","fontSize":36,"fontWeight":"700","fontStyle":"normal","textAlign":"left","color":"#0f172a","backgroundColor":"transparent","borderRadius":8,"opacity":1,"shadow":"none","animation":"fadeIn"}',
        @IpAddress   = N'127.0.0.1',
        @Username    = N'admin';

    DECLARE @Slide2Bullets NVARCHAR(MAX) = CONCAT(
        NCHAR(8226), N' Drag and drop elements freely on the 16:9 canvas', NCHAR(10),
        NCHAR(8226), N' Reorder slide thumbnails on the left sidebar', NCHAR(10),
        NCHAR(8226), N' Customize typography, shadows, and animations on the right'
    );

    EXEC dbo.sp_AddSlideElement
        @SlideId     = @Slide2Id,
        @ElementType = N'text',
        @Content     = @Slide2Bullets,
        @PosX        = 70, @PosY = 150, @Width = 820, @Height = 220, @ZIndex = 2,
        @StyleJson   = N'{"fontFamily":"Inter, Segoe UI, sans-serif","fontSize":22,"fontWeight":"400","fontStyle":"normal","textAlign":"left","color":"#334155","backgroundColor":"#ffffff","borderRadius":12,"opacity":1,"shadow":"md","animation":"slideUp"}',
        @IpAddress   = N'127.0.0.1',
        @Username    = N'admin';
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Presentations WHERE Title = N'Q4 Growth & Strategy')
BEGIN
    DECLARE @Deck2Out TABLE (PresentationId INT);
    INSERT INTO @Deck2Out (PresentationId)
    EXEC dbo.sp_CreatePresentation
        @Title       = N'Q4 Growth & Strategy',
        @Description = N'Executive business review with KPI cards and roadmap',
        @IpAddress   = N'127.0.0.1',
        @Username    = N'admin';

    DECLARE @Deck2Id INT = (SELECT TOP 1 PresentationId FROM @Deck2Out);
    DECLARE @Deck2S1 INT = (SELECT TOP 1 SlideId FROM dbo.Slides WHERE PresentationId = @Deck2Id ORDER BY SlideOrder ASC);

    UPDATE dbo.Slides SET BackgroundColor = N'#0f172a', TransitionType = N'slide' WHERE SlideId = @Deck2S1;
    DELETE FROM dbo.SlideElements WHERE SlideId = @Deck2S1;

    EXEC dbo.sp_AddSlideElement
        @SlideId = @Deck2S1, @ElementType = N'text', @Content = N'Q4 Growth & Strategy',
        @PosX = 80, @PosY = 145, @Width = 800, @Height = 90, @ZIndex = 1,
        @StyleJson = N'{"fontFamily":"Playfair Display, Georgia, serif","fontSize":48,"fontWeight":"700","fontStyle":"normal","textAlign":"center","color":"#f8fafc","backgroundColor":"transparent","borderRadius":8,"opacity":1,"shadow":"none","animation":"fadeIn"}',
        @IpAddress = N'127.0.0.1', @Username = N'admin';

    EXEC dbo.sp_AddSlideElement
        @SlideId = @Deck2S1, @ElementType = N'text', @Content = N'Revenue +42% YoY  |  99.9% Uptime  |  Global Launch Ready',
        @PosX = 140, @PosY = 265, @Width = 680, @Height = 68, @ZIndex = 2,
        @StyleJson = N'{"fontFamily":"Inter, Segoe UI, sans-serif","fontSize":20,"fontWeight":"600","fontStyle":"normal","textAlign":"center","color":"#93c5fd","backgroundColor":"#1e293b","borderRadius":12,"opacity":1,"shadow":"md","animation":"slideUp"}',
        @IpAddress = N'127.0.0.1', @Username = N'admin';

    DECLARE @Deck3Out TABLE (PresentationId INT);
    INSERT INTO @Deck3Out (PresentationId)
    EXEC dbo.sp_CreatePresentation
        @Title       = N'Modern Web Architecture',
        @Description = N'Clean Stored Procedure driven ASP.NET Core & SQL Server blueprint',
        @IpAddress   = N'127.0.0.1',
        @Username    = N'admin';

    DECLARE @Deck3Id INT = (SELECT TOP 1 PresentationId FROM @Deck3Out);
    DECLARE @Deck3S1 INT = (SELECT TOP 1 SlideId FROM dbo.Slides WHERE PresentationId = @Deck3Id ORDER BY SlideOrder ASC);

    UPDATE dbo.Slides SET BackgroundColor = N'#ecfeff', TransitionType = N'zoom' WHERE SlideId = @Deck3S1;
    DELETE FROM dbo.SlideElements WHERE SlideId = @Deck3S1;

    EXEC dbo.sp_AddSlideElement
        @SlideId = @Deck3S1, @ElementType = N'text', @Content = N'Modern Web Architecture',
        @PosX = 80, @PosY = 155, @Width = 800, @Height = 90, @ZIndex = 1,
        @StyleJson = N'{"fontFamily":"Inter, Segoe UI, sans-serif","fontSize":44,"fontWeight":"700","fontStyle":"normal","textAlign":"center","color":"#0f172a","backgroundColor":"transparent","borderRadius":8,"opacity":1,"shadow":"none","animation":"zoomIn"}',
        @IpAddress = N'127.0.0.1', @Username = N'admin';

    EXEC dbo.sp_AddSlideElement
        @SlideId = @Deck3S1, @ElementType = N'text', @Content = N'ASP.NET Core 8.0  •  SQL Server Stored Procedures  •  16:9 Web Player',
        @PosX = 110, @PosY = 265, @Width = 740, @Height = 65, @ZIndex = 2,
        @StyleJson = N'{"fontFamily":"Roboto Mono, Consolas, monospace","fontSize":18,"fontWeight":"600","fontStyle":"normal","textAlign":"center","color":"#0e7490","backgroundColor":"#ffffff","borderRadius":10,"opacity":1,"shadow":"md","animation":"slideUp"}',
        @IpAddress = N'127.0.0.1', @Username = N'admin';
END
GO

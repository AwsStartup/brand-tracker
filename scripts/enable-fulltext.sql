-- Run against TopProblem after adding FullText to SQLEXPRESS01.
-- No native VECTOR type is required for the application's SQL exact vector store.
IF COALESCE(FULLTEXTSERVICEPROPERTY('IsFullTextInstalled'), 0) <> 1
    THROW 51000, 'Install FullText on this SQL instance first.', 1;
GO
IF NOT EXISTS (SELECT 1 FROM sys.fulltext_catalogs WHERE name = 'TopProblemSearch')
    CREATE FULLTEXT CATALOG TopProblemSearch;
GO
IF NOT EXISTS (SELECT 1 FROM sys.fulltext_indexes WHERE object_id = OBJECT_ID('dbo.Contents'))
    CREATE FULLTEXT INDEX ON dbo.Contents(Title LANGUAGE 1033, Body LANGUAGE 1033)
    KEY INDEX PK_Contents ON TopProblemSearch WITH CHANGE_TRACKING AUTO, STOPLIST = OFF;
GO
SELECT FULLTEXTSERVICEPROPERTY('IsFullTextInstalled') AS FullTextInstalled,
       FULLTEXTCATALOGPROPERTY('TopProblemSearch', 'PopulateStatus') AS PopulateStatus;

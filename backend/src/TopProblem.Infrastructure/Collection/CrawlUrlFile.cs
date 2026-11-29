using System.IO.Compression;
using System.Text;
using System.Xml;
using System.Xml.Linq;

namespace TopProblem.Infrastructure;

// Deliberately narrow import format: one sheet, URL in A1, plain-text URLs in column A.
// No formula evaluation, external links, macros, or ZIP extraction to disk.
public static class CrawlUrlFile
{
    public const int MaxBytes = 1_000_000;
    private static readonly XNamespace S = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    public static string[] Read(byte[] data, string format)
    {
        if (data.Length > MaxBytes) throw new ArgumentException("File tối đa 1 MB.");
        if (format == "txt")
        {
            string text;
            try { text = new UTF8Encoding(false, true).GetString(data).TrimStart('\uFEFF'); }
            catch (DecoderFallbackException) { throw new ArgumentException("Lưu TXT bằng UTF-8."); }
            return Lines(text.Split('\n').Select(s => s.TrimEnd('\r')).ToArray(), false);
        }
        if (format != "xlsx") throw new ArgumentException("Chỉ nhận TXT UTF-8 hoặc Excel .xlsx. Chuyển file .xls sang .xlsx trước khi nhập.");
        try
        {
            using var zip = new ZipArchive(new MemoryStream(data), ZipArchiveMode.Read);
            if (zip.Entries.Count > 200 || zip.Entries.Sum(e => e.Length) > 4_000_000 || zip.Entries.Any(e => e.Length > 2_000_000) ||
                zip.Entries.GroupBy(e => e.FullName).Any(g => g.Count() > 1)) throw new ArgumentException("Workbook quá lớn hoặc cấu trúc không hợp lệ.");
            XDocument Xml(string name)
            {
                var entry = zip.GetEntry(name) ?? throw new ArgumentException("File Excel thiếu thành phần bắt buộc.");
                using var stream = entry.Open();
                using var reader = XmlReader.Create(stream, new() { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, MaxCharactersInDocument = 2_000_000 });
                return XDocument.Load(reader);
            }
            var sheets = Xml("xl/workbook.xml").Descendants(S + "sheet").ToArray();
            if (sheets.Length != 1) throw new ArgumentException("Dùng workbook có đúng một sheet và cột A tên URL; tải file mẫu để bắt đầu.");
            var rid = (string?)sheets[0].Attribute(XName.Get("id", "http://schemas.openxmlformats.org/officeDocument/2006/relationships"));
            var relation = Xml("xl/_rels/workbook.xml.rels").Root?.Elements().SingleOrDefault(e => (string?)e.Attribute("Id") == rid);
            var target = (string?)relation?.Attribute("Target");
            if (target == null || (string?)relation?.Attribute("TargetMode") == "External") throw new ArgumentException("Sheet không hợp lệ.");
            var name = target.StartsWith("/xl/", StringComparison.Ordinal) ? target[1..] : "xl/" + target;
            if (!name.StartsWith("xl/worksheets/", StringComparison.Ordinal) || name.Contains("..") || name.Contains('\\')) throw new ArgumentException("Đường dẫn sheet không hợp lệ.");
            var shared = zip.GetEntry("xl/sharedStrings.xml") == null ? [] : Xml("xl/sharedStrings.xml").Descendants(S + "si")
                .Select(e => string.Concat(e.Descendants(S + "t").Select(t => t.Value))).ToArray();
            var values = new SortedDictionary<int, string>();
            foreach (var cell in Xml(name).Descendants(S + "sheetData").Descendants(S + "c"))
            {
                var reference = (string?)cell.Attribute("r") ?? "";
                if (cell.Element(S + "f") != null) throw new ArgumentException("Dùng URL dạng văn bản, không dùng công thức HYPERLINK hoặc công thức Excel.");
                var type = (string?)cell.Attribute("t");
                var value = type == "inlineStr" ? string.Concat(cell.Descendants(S + "t").Select(t => t.Value)) : cell.Element(S + "v")?.Value ?? "";
                if (type == "s") {
                    if (!int.TryParse(value, out var index) || index < 0 || index >= shared.Length) throw new ArgumentException("Ô Excel không hợp lệ.");
                    value = shared[index];
                }
                if (string.IsNullOrWhiteSpace(value)) continue;
                if (!reference.StartsWith('A') || !int.TryParse(reference[1..], out var row) || row < 1 || row > 10000)
                    throw new ArgumentException("Chỉ đặt dữ liệu ở cột A, mỗi hàng một URL.");
                if (!values.TryAdd(row, value)) throw new ArgumentException("Workbook có ô trùng.");
                if (values.Count > 51) throw new ArgumentException("Tối đa 50 URL mỗi file.");
            }
            if (!values.TryGetValue(1, out var header) || !header.Trim().Equals("URL", StringComparison.OrdinalIgnoreCase))
                throw new ArgumentException("Ô A1 phải là URL. Dữ liệu bắt đầu từ A2.");
            return Lines(values.Values.ToArray(), true);
        }
        catch (Exception e) when (e is InvalidDataException or XmlException or IOException or InvalidOperationException)
        { throw new ArgumentException("Không đọc được Excel .xlsx. Dùng file mẫu, một sheet với cột A tên URL."); }
    }

    private static string[] Lines(string[] lines, bool header)
    {
        var urls = lines.Select(s => s.Trim()).Where(s => s.Length > 0 && !s.StartsWith('#')).ToList();
        if (urls.Count > 0 && urls[0].Equals("URL", StringComparison.OrdinalIgnoreCase)) urls.RemoveAt(0);
        if (urls.Count is < 1 or > 50 || urls.Any(u => u.Length > 2048)) throw new ArgumentException("File cần 1–50 URL, mỗi URL tối đa 2.048 ký tự.");
        return urls.ToArray();
    }

    public static byte[] Template()
    {
        using var buffer = new MemoryStream();
        using (var zip = new ZipArchive(buffer, ZipArchiveMode.Create, true))
        {
            void Put(string name, string xml) { using var writer = new StreamWriter(zip.CreateEntry(name).Open(), new UTF8Encoding(false)); writer.Write(xml); }
            Put("[Content_Types].xml", """<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>""");
            Put("_rels/.rels", """<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>""");
            Put("xl/workbook.xml", """<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="URLs" sheetId="1" r:id="rId1"/></sheets></workbook>""");
            Put("xl/_rels/workbook.xml.rels", """<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>""");
            Put("xl/worksheets/sheet1.xml", """<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="85" customWidth="1"/></cols><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>URL</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>https://www.youtube.com/watch?v=abcdefghijk</t></is></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/</t></is></c></row></sheetData></worksheet>""");
        }
        return buffer.ToArray();
    }
}

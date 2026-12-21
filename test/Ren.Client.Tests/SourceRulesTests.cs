using System.Text.RegularExpressions;

namespace Ren.Client.Tests;

/// <summary>
/// Rules the library's source keeps to, which a test elsewhere would only catch by chance.
/// </summary>
[TestClass]
public partial class SourceRulesTests
{
    [GeneratedRegex(@"new\s+ResizeObserver\b")]
    private static partial Regex NewResizeObserver();

    /// <summary>
    /// A ResizeObserver whose callback changes the size of what it observes makes the browser
    /// report "ResizeObserver loop completed with undelivered notifications", which
    /// Ren.ResizeObserverUtils avoids.
    /// </summary>
    [TestMethod]
    public void OnlyResizeObserverUtils_CreatesAResizeObserver()
    {
        var problems = Directory.EnumerateFiles(Path.Combine(RepoFiles.Root, "src"), "*.js", SearchOption.AllDirectories)
            .Select(file => Path.GetRelativePath(RepoFiles.Root, file).Replace('\\', '/'))
            .Where(name => name != "src/utils/ren-resize-observer-utils.js")
            .Where(name => NewResizeObserver().IsMatch(File.ReadAllText(Path.Combine(RepoFiles.Root, name))))
            .Select(name => name + " creates a ResizeObserver: use Ren.ResizeObserverUtils.create")
            .ToList();

        CollectionAssert.AreEqual(Array.Empty<string>(), problems, string.Join("\n", problems));
    }
}

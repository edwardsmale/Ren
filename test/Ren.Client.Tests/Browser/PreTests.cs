using Microsoft.Playwright;

namespace Ren.Client.Tests.Browser;

// These tests cover <ren-pre>, which shows preformatted text with its long lines wrapped and the
// names in it coloured.  Which names are is covered by pre-highlighter.test.js.
[TestClass]
public class PreTests : BrowserTest
{
    private const string Fixture = "pre.html";

    private static Task<string> StyleAsync(ILocator locator, string property) =>
        locator.EvaluateAsync<string>(
            "(element, property) => getComputedStyle(element).getPropertyValue(property)", property);

    [TestMethod("a ren-pre shows its text in a pre that wraps, keeping its lines, with its names coloured")]
    public async Task ARenPreShowsItsText()
    {
        await Ren.OpenAsync(Fixture);

        var pre = Page.Locator("pre.ren-pre.js-notes");
        var names = pre.Locator("span");

        await Expect(names).ToHaveTextAsync(new[] { "FirstName", "Pond", "Fish.Name", "Pond.cs:12" });

        // The layout the fixture is put in indents each of its lines, which the text keeps.
        var indent = new string(' ', 12);

        Expect(await pre.EvaluateAsync<string>("element => element.textContent"))
            .ToBe(indent + "uses FirstName, Pond, Fish.Name and Pond.cs:12\n" + indent + "    LastName");

        Expect(await StyleAsync(pre, "white-space")).ToBe("pre-wrap");
        Expect(await StyleAsync(pre, "color")).ToBe("rgb(34, 34, 34)");
        Expect(await StyleAsync(pre, "background-color")).ToBe("rgb(245, 245, 245)");

        for (var i = 0; i < 3; i++)
        {
            Expect(await StyleAsync(names.Nth(i), "color")).ToBe("rgb(74, 80, 168)");
        }

        // The filename with a line number has its own colour.
        Expect(await StyleAsync(names.Nth(3), "color")).ToBe("rgb(163, 78, 27)");

        // What follows it is left alone.
        await Expect(Page.Locator(".js-after span")).ToHaveCountAsync(0);
    }
}

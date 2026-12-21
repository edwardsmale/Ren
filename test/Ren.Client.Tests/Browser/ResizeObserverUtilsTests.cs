namespace Ren.Client.Tests.Browser;

// These tests cover Ren.ResizeObserverUtils, which watches elements' sizes without the browser
// reporting a resize observer loop.
[TestClass]
public class ResizeObserverUtilsTests : BrowserTest
{
    // Opens a page with a box to observe, keeping the page's errors in window.pageErrors.
    private async Task OpenAsync()
    {
        await Page.AddInitScriptAsync("""
            window.pageErrors = [];
            window.addEventListener("error", e => window.pageErrors.push(e.message));
            """);

        await Ren.OpenAsync("popup-host.html");
        await Page.EvaluateAsync("""
            () => {
                for (const id of ["box1", "box2"]) {
                    const box = document.createElement("div");
                    box.id = id;
                    box.style.cssText = "width: 100px; height: 50px;";
                    document.body.appendChild(box);
                }
            }
            """);
    }

    // Waits for two frames to be drawn, so a call due in the next frame has been made.
    private Task NextFramesAsync() => Page.EvaluateAsync("""
        () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        """);

    // Widens the box by 10px each time it is called back, five times, as laying content out
    // in what is observed can.
    private const string WidenItself = """
        (box, calls) => () => {
            calls.push(box.offsetWidth);
            if (calls.length < 5) box.style.width = (box.offsetWidth + 10) + "px";
        }
        """;

    [TestMethod("a plain ResizeObserver that resizes what it observes raises a loop error")]
    public async Task APlainResizeObserverThatResizesWhatItObservesRaisesALoopError()
    {
        await OpenAsync();

        await Page.EvaluateAsync($$"""
            () => {
                const box = document.getElementById("box1");
                window.calls = [];
                new ResizeObserver(({{WidenItself}})(box, window.calls)).observe(box);
            }
            """);

        await Poll(() => Page.EvaluateAsync<int>("() => window.calls.length")).ToBe(5);

        Expect(await Page.EvaluateAsync<string>("() => window.pageErrors.join('\\n')"))
            .ToContain("ResizeObserver loop completed with undelivered notifications.");
    }

    [TestMethod("a callback that resizes what it observes raises no loop error")]
    public async Task ACallbackThatResizesWhatItObservesRaisesNoLoopError()
    {
        await OpenAsync();

        await Page.EvaluateAsync($$"""
            () => {
                const box = document.getElementById("box1");
                window.calls = [];
                Ren.ResizeObserverUtils.create(({{WidenItself}})(box, window.calls)).observe(box);
            }
            """);

        await Poll(() => Page.EvaluateAsync<int>("() => window.calls.length")).ToBe(5);
        await NextFramesAsync();

        Expect(await Page.EvaluateAsync<int[]>("() => window.calls")).ToEqual(new[] { 100, 110, 120, 130, 140 });
        Expect(await Page.EvaluateAsync<string[]>("() => window.pageErrors")).ToEqual(Array.Empty<string>());
    }

    [TestMethod("changes in the same frame are called back once, with the elements that changed")]
    public async Task ChangesInTheSameFrameAreCalledBackOnce()
    {
        await OpenAsync();

        await Page.EvaluateAsync("""
            () => {
                window.calls = [];
                const observer = Ren.ResizeObserverUtils.create(elements => window.calls.push(elements.map(e => e.id)));
                observer.observe(document.getElementById("box1"));
                observer.observe(document.getElementById("box2"));
            }
            """);

        await NextFramesAsync();

        await Page.EvaluateAsync("""
            () => {
                document.getElementById("box1").style.width = "150px";
                document.getElementById("box2").style.width = "150px";
            }
            """);

        await NextFramesAsync();

        // The first call is for starting to observe them, as a ResizeObserver's is.
        Expect(await Page.EvaluateAsync<string[][]>("() => window.calls"))
            .ToEqual(new[] { new[] { "box1", "box2" }, new[] { "box1", "box2" } });
    }

    [TestMethod("watching only the width, a change of height isn't called back")]
    public async Task WatchingOnlyTheWidthAChangeOfHeightIsNotCalledBack()
    {
        await OpenAsync();

        await Page.EvaluateAsync("""
            () => {
                window.calls = 0;
                Ren.ResizeObserverUtils.create(() => window.calls++, { dimension: "width" })
                    .observe(document.getElementById("box1"));
            }
            """);

        await NextFramesAsync();
        await Page.EvaluateAsync("() => document.getElementById('box1').style.height = '80px'");
        await NextFramesAsync();

        Expect(await Page.EvaluateAsync<int>("() => window.calls")).ToBe(1);

        await Page.EvaluateAsync("() => document.getElementById('box1').style.width = '80px'");
        await NextFramesAsync();

        Expect(await Page.EvaluateAsync<int>("() => window.calls")).ToBe(2);
    }

    [TestMethod("once disconnected, a call due in the next frame isn't made")]
    public async Task OnceDisconnectedACallDueInTheNextFrameIsNotMade()
    {
        await OpenAsync();

        await Page.EvaluateAsync("""
            () => {
                window.calls = 0;
                window.observer = Ren.ResizeObserverUtils.create(() => window.calls++);
                window.observer.observe(document.getElementById("box1"));
            }
            """);

        await NextFramesAsync();

        // Disconnected in the frame the change is reported in, before its call is made.
        await Page.EvaluateAsync("""
            () => new Promise(resolve => {
                const box = document.getElementById("box1");
                new ResizeObserver(() => { window.observer.disconnect(); resolve(); }).observe(box);
                requestAnimationFrame(() => box.style.width = "150px");
            })
            """);

        await NextFramesAsync();

        Expect(await Page.EvaluateAsync<int>("() => window.calls")).ToBe(1);
    }
}

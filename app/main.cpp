#include "bridge.hpp"
#include <iostream>
#include <string_view>
#include <saucer/smartview.hpp>

namespace pps {
void embed_assets(saucer::webview& view);

coco::stray open_workspace(saucer::application* app, bool smoke, bool& verified) {
    auto window = saucer::window::create(app).value();
    auto view = saucer::smartview::create({.window = window}).value();
    window->set_decorations(saucer::window::decoration::partial);
    window->set_title("PPS — Phương pháp số");
    window->set_size({1320, 850});
    window->set_min_size({760, 560});
    view.expose("solve", [](const std::string& json) { return dispatch(json); });
    view.expose("isFullscreen", [window] { return window->fullscreen(); });
    view.expose("setFullscreen", [window](bool enabled) { window->set_fullscreen(enabled); });
    embed_assets(view);
    if (smoke) {
        view.expose("rendered", [app, &verified](const std::string& answer) {
            verified = answer == "2.69921875 / S₂";
            std::cout << "WebView result " << answer << std::endl;
            app->quit();
        });
        view.inject({.code = R"js(
            let initialAnswer, toggled = 0;
            setTimeout(() => window.saucer.exposed.rendered('timeout at toggle ' + toggled + ', ' + document.querySelectorAll('.window-controls button').length + ' window controls, ' + document.querySelector('h1')?.textContent), 12000);
            const probe = setInterval(() => {
                if (initialAnswer) {
                    const item = document.querySelector('.method-menu [role=menuitem]');
                    if (item) item.click();
                    const pieces = document.querySelectorAll('.branch-name msub');
                    const active = document.querySelector('.branch[data-selected] msub');
                    if (pieces.length !== 4 || active?.textContent !== 'S2') return;
                    clearInterval(probe);
                    document.fonts.ready.then(() => {
                        const [base, index] = active.children;
                        const lowered = index.getBoundingClientRect().bottom > base.getBoundingClientRect().bottom;
                        window.saucer.exposed.rendered(initialAnswer + (lowered ? ' / S₂' : ' / invalid subscript'));
                    });
                    return;
                }
                const answer = document.querySelector('.pps-value strong');
                const marks = document.querySelectorAll('.derivation li:first-child td[data-marked]');
                const dock = document.querySelectorAll('.method-dock .dock-key');
                if (answer && marks.length === 5) {
                    if (toggled !== 1 && (dock.length !== 6 || !document.querySelector('.surface canvas')?.width)) return;
                    const toggle = document.querySelector('.toggle-input');
                    const inputs = document.querySelector('.input-pane');
                    if (!toggle || document.querySelectorAll('.window-controls button').length !== 3) return;
                    if (inputs.inert !== (toggled === 1)) return;
                    if (toggled < 2) {
                        if (toggled && !document.querySelector('.focus-name')) return;
                        ++toggled;
                        toggle.click();
                        return;
                    }
                    initialAnswer = answer.textContent;
                    const spline = document.querySelector('.dock-key[aria-label="Spline"]');
                    spline.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true}));
                }
            }, 100);
        )js", .run_at = saucer::script::time::ready});
    }
    view.serve("/index.html");
    window->set_fullscreen(true);
    window->show();
    co_await app->finish();
}
} // namespace pps

int main(int argc, char** argv) {
    const bool smoke = argc == 2 && std::string_view(argv[1]) == "--smoke-test";
    bool verified = false;
    const auto status = saucer::application::create({.id = "vn.pps.workbench"})->run(
        [smoke, &verified](saucer::application* app) { return pps::open_workspace(app, smoke, verified); });
    return smoke && !verified ? 1 : status;
}

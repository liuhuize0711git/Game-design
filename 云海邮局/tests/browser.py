"""Optional headless browser acceptance tests. Run with Python Playwright and Chromium."""
import functools
import http.server
import os
import pathlib
import shutil
import tempfile
import threading

from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parents[1]


class Static(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def tour(page):
    """Click actual UI buttons, including animation completion and local records."""
    page.set_viewport_size({'width': 1366, 'height': 768})
    page.locator('#isle2').click()
    expect(page.locator('#message')).to_have_class('alert')
    page.locator('#hint').click()
    expect(page.locator('#isle1.suggest')).to_be_visible()
    page.locator('#compare').click()
    expect(page.locator('.option.optimal')).to_contain_text('风车岛')
    page.locator('summary').click()
    expect(page.locator('.bars span')).to_have_count(5)
    page.locator('.option.optimal').click()
    page.keyboard.press('z')
    expect(page.locator('#undo')).to_be_disabled()
    # Plan a dead end. Recover the longest viable prefix without replaying the level.
    for i in [1, 0, 1, 0, 1]:
        page.locator(f'#isle{i}').click()
    page.locator('#hint').click()
    page.locator('#compare').click()
    page.get_by_role('button', name='撤销 2 步').click()
    expect(page.locator('#fuel')).to_have_text('3 / 6')
    page.locator('#reset').click()
    page.locator('#audio').click()
    expect(page.locator('#audio')).to_have_attribute('aria-pressed', 'false')
    page.locator('#audio').click()
    for i in range(12):
        if i % 2:
            page.set_viewport_size({'width': 375, 'height': 667})
        else:
            page.set_viewport_size({'width': 1280, 'height': 720})
        expect(page.locator('#number')).to_have_text(f'{i+1:02}')
        # Follow in-game hints. Each step must become a real clickable island.
        for _ in range(15):
            if page.locator('#isle2.at').count():
                break
            page.locator('#hint').click()
            page.locator('.isle.suggest').click()
        expect(page.locator('#go.ready')).to_be_enabled()
        page.locator('#go').click()
        if i:
            page.locator('#go').click()
        expect(page.locator('#heading')).to_have_text('全线送达' if i == 11 else '投递成功', timeout=7000)
        assert page.locator('.stars .lit').count() == 3
        page.locator('.actions .primary').click()
    expect(page.locator('#heading')).to_have_text('航线册')
    expect(page.locator('#modal')).to_contain_text('36 / 36')
    page.reload()
    page.locator('#atlas').click()
    expect(page.locator('#modal')).to_contain_text('36 / 36')
    page.locator('[data-story="0"]').click()
    page.get_by_text('回放', exact=True).click()
    page.locator('#go').click()
    expect(page.locator('#heading')).to_have_text('投递成功')


def postcard(page, filename):
    page.locator('.music button').click()
    expect(page.locator('.music')).to_have_class('music playing')
    with page.expect_download(timeout=4500) as download:
        page.locator('#souvenir').click()
    download.value.save_as(filename)
    assert filename.read_bytes().startswith(b'\x89PNG') and b'SkyPost\x00SP1-' in filename.read_bytes()
    page.locator('.close').click()
    page.locator('#studio').click()
    page.locator('#cardFile').set_input_files(filename)
    expect(page.locator('#heading')).to_have_text('收到一张明信片')
    page.get_by_text('回放来信').click()
    page.locator('#go').click()
    expect(page.locator('#heading')).to_have_text('回放结束')
    page.get_by_text('自己挑战').click()
    expect(page.locator('#title')).to_have_text('自制航线')
    expect(page.locator('#undo')).to_be_disabled()


def studio(page):
    page.locator('#studio').click()
    page.locator('#editMap').click()
    page.locator('#capacity').select_option('1')
    expect(page.locator('#share')).to_be_disabled()
    page.locator('#capacity').select_option('6')
    page.locator('#isle1').click()
    expect(page.locator('#isle1 .cell')).to_be_visible()
    first = page.locator('#links button').first
    for _ in range(6):
        first.click()
    page.locator('#share').click()
    code = page.locator('#code').input_value()
    assert code.startswith('SP1-')
    page.locator('.close').click()
    page.locator('#test').click()
    expect(page.locator('#title')).to_have_text('自制航线')
    page.locator('#studio').click()
    page.locator('#code').fill('SP1-xxx')
    page.get_by_text('载入航图码').click()
    expect(page.locator('#error')).not_to_be_empty()
    page.locator('#code').fill(code)
    page.get_by_text('载入航图码').click()
    expect(page.locator('#isle1 .cell')).to_be_visible()
    page.locator('#daily').click()
    page.locator('.actions .primary').click()
    expect(page.locator('#title')).to_have_text('每日航线')
    assert page.locator('.badge .envelope').count() == 4
    for _ in range(12):
        if page.locator('#isle2.at').count():
            break
        page.locator('#hint').click()
        page.locator('.isle.suggest').click()
    page.locator('#go.ready').click()
    page.locator('#go').click()
    expect(page.locator('.stars .lit')).to_have_count(3)
    page.locator('.close').click()
    page.locator('#help').click()
    expect(page.locator('#heading')).to_have_text('飞行指南')
    page.keyboard.press('Escape')


def check(browser, base, tmp):
    errors = []
    page = browser.new_page(locale='zh-CN')
    page.set_default_timeout(3000)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/index.html')
    tour(page)
    print('Web · 12 条航线全部三星，刷新保存，回放成功')
    postcard(page, tmp / 'web.png')
    print('Web · 试听、导出、导入和回放明信片成功')
    studio(page)
    print('Web · 编辑、试飞、载入题码、每日挑战成功')
    page.close()
    page = browser.new_page(locale='zh-CN', viewport={'width': 390, 'height': 844})
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(3500)
    page.context.set_offline(True)
    requests = []
    page.on('request', lambda r: requests.append(r.url[:60]))
    page.set_content((ROOT / '开始游戏.html').read_text(encoding='utf-8'))
    for i in [1, 6, 5, 2]:
        page.locator(f'#isle{i}').click()
    page.locator('#go').click()
    page.locator('#go').click()
    postcard(page, tmp / 'offline.png')
    assert requests == [], requests
    assert errors == [], errors
    print('无网络、无本地存储 · 单文件内容投递成功，明信片往返，零外部请求')
    page.close()


if __name__ == '__main__':
    handler = functools.partial(Static, directory=str(ROOT))
    chromium = os.getenv('CHROMIUM') or shutil.which('chromium')
    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, \
            sync_playwright() as engine, tempfile.TemporaryDirectory() as tmp:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = engine.chromium.launch(executable_path=chromium)
        try:
            check(browser, f'http://127.0.0.1:{server.server_port}', pathlib.Path(tmp))
        finally:
            browser.close()
            server.shutdown()

"""Send only Yandex answer IDs to the owner's Telegram account."""
import asyncio
import hmac
import os
import re
import signal
from pathlib import Path
import aiosqlite
from aiohttp import web
from aiogram import Bot
from aiogram.types import LinkPreviewOptions

FORM_ID = '6b0fdfb9c45c070edfc9bc89'

async def main():
    secret = os.environ['FORMS_WEBHOOK_SECRET']
    if len(secret) < 32:
        raise ValueError('Invalid webhook configuration')
    database = Path(os.environ['STATE_DIRECTORY']) / 'notifications.sqlite3'
    async with aiosqlite.connect(database) as db:
        await db.execute('CREATE TABLE IF NOT EXISTS delivered (answer_id TEXT PRIMARY KEY, sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)')
        await db.commit()
    lock = asyncio.Lock()
    async with Bot(token=os.environ['BOT_TOKEN']) as bot:
        async def notify(request):
            if not hmac.compare_digest(request.match_info['key'], secret):
                return web.json_response({'ok': False}, status=403)
            try:
                payload = await request.json()
                if not isinstance(payload, dict) or set(payload) != {'answer_id'}:
                    raise ValueError()
                answer_id = str(payload['answer_id'])
                if not re.fullmatch(r'[1-9][0-9]{0,18}', answer_id):
                    raise ValueError()
            except (ValueError, TypeError):
                return web.json_response({'ok': False}, status=400)
            async with lock, aiosqlite.connect(database) as db:
                async with db.execute('SELECT 1 FROM delivered WHERE answer_id = ?', (answer_id,)) as cursor:
                    if await cursor.fetchone():
                        return web.json_response({'ok': True})
                message = ('Новая заявка с levmich.studio\n'
                           f'Номер ответа в Яндекс Формах: {answer_id}\n\n'
                           'Контакт и описание задачи доступны в кабинете Яндекса.\n'
                           f'https://forms.yandex.ru/cloud/admin/{FORM_ID}/answers')
                try:
                    await asyncio.wait_for(bot.send_message(
                        int(os.environ['ADMIN_TG_ID']), message, parse_mode=None,
                        link_preview_options=LinkPreviewOptions(is_disabled=True)), timeout=10)
                except Exception:
                    return web.json_response({'ok': False}, status=502)
                await db.execute('INSERT INTO delivered(answer_id) VALUES (?)', (answer_id,))
                await db.commit()
            return web.json_response({'ok': True})
        app = web.Application(client_max_size=1024)
        app.router.add_post('/form-notification/{key}', notify)
        runner = web.AppRunner(app, access_log=None)
        await runner.setup()
        await web.TCPSite(runner, '127.0.0.1', 4183).start()
        stop = asyncio.Event()
        loop = asyncio.get_running_loop()
        for sig in (signal.SIGINT, signal.SIGTERM):
            loop.add_signal_handler(sig, stop.set)
        try:
            await stop.wait()
        finally:
            await runner.cleanup()

if __name__ == '__main__':
    asyncio.run(main())

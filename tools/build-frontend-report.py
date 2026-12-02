from pathlib import Path
import os
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate

root = Path(__file__).resolve().parent.parent
fonts = Path(os.environ["WINDIR"]) / "Fonts"
for name, file in [("Arial", "arial.ttf"), ("ArialBold", "arialbd.ttf")]:
    pdfmetrics.registerFont(TTFont(name, str(fonts / file)))

title = ParagraphStyle("Title", fontName="ArialBold", fontSize=27, leading=33, spaceAfter=9)
heading = ParagraphStyle("Heading", fontName="ArialBold", fontSize=14, leading=19, spaceBefore=12, spaceAfter=5, keepWithNext=True)
body = ParagraphStyle("Body", fontName="Arial", fontSize=11, leading=16, spaceAfter=7)
label = ParagraphStyle("Label", parent=body, fontName="ArialBold", fontSize=10, textColor=HexColor("#315540"), spaceAfter=14)
story = [
    Paragraph("УЧЕБНАЯ ПРАКТИКА / ДНИ 5–8", label),
    Paragraph("Реализация мини-вики", title),
    Paragraph("Джейсон Броди — Far Cry 3", body),
]
sections = [
    ("День 5. Структура проекта",
     "Главная страница вынесена в корень репозитория. Стили, скрипты и изображения разложены по папкам. "
     "В HTML выделены шапка, содержимое, тематические разделы и подвал. Параметры Live Server сохранены в проекте."),
    ("Дни 6–7. Вёрстка и адаптация",
     "Вёрстка использует Flexbox, Grid, CSS-переменные и классы в стиле BEM. На телефоне портрет расположен "
     "над текстом, карточки идут в одну колонку, а список меток размещается под картой. "
     "Изображение карты начинает загружаться при открытии раздела."),
    ("День 8. Интерактивность и обратная связь",
     "Работают меню, якорная прокрутка, галерея с клавиатурным управлением и переходы между гайдами и метками. "
     "По замечанию ревьюера добавлены анимации карточек, снимков и выбора метки с учётом уменьшенного движения. "
     "Форма проверяет поля, блокирует повторную отправку во время запроса и сохраняет текст при сбое."),
    ("Проверка и технические решения",
     "ESLint, Stylelint и HTML Validate прошли без ошибок. Сценарии проверены через локальный HTTP-сервер "
     "в Edge, Chrome и Firefox на ширинах 320, 390, 768, 820, 1200 и 1440 px. "
     "Тесты воспроизвели ограничение частоты, сбой сети и успешную отправку с имитацией ответа сервиса. "
     "Для реальной отправки нужен адрес формы Formspree. Проверка расширения Live Server в VSCodium отложена."),
    ("Вывод",
     "На этом этапе отработаны адаптивные сетки, управление фокусом, обработка ошибок сети и ведение истории изменений в Git."),
]
for name, description in sections:
    story.extend([Paragraph(name, heading), Paragraph(description, body)])
story.append(Paragraph(
    '<link href="https://github.com/F4aqkk/FR3JB" color="#315540">Открытый репозиторий</link> · '
    '<link href="https://www.figma.com/design/aC6sHPiiwXVCBjo3ybBvZv/FR3JB" color="#315540">Макеты Figma</link>', body
))
SimpleDocTemplate(str(root / "design" / "report-days-5-8.pdf"), pagesize=A4,
                  leftMargin=45, rightMargin=45, topMargin=42, bottomMargin=42,
                  title="FR3JB — отчёт за дни 5–8").build(story)

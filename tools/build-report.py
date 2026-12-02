"""Generate the two-page design report."""
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Paragraph
import os

ROOT = Path(__file__).resolve().parent.parent
DESIGN = ROOT / "design"
FONT_DIR = Path(os.environ["WINDIR"]) / "Fonts"
pdfmetrics.registerFont(TTFont("Arial", FONT_DIR / "arial.ttf"))
pdfmetrics.registerFont(TTFont("ArialBold", FONT_DIR / "arialbd.ttf"))
pdfmetrics.registerFontFamily("Arial", normal="Arial", bold="ArialBold")

C = Canvas(str(DESIGN / "report.pdf"), pagesize=A4)
C.setTitle("Джейсон Броди — учебная практика, дни 2–4")
WIDTH, HEIGHT = A4
MARGIN = 44
TEXT_WIDTH = WIDTH - MARGIN * 2
INK = colors.HexColor("#17231D")
MUTED = colors.HexColor("#465A4D")
GREEN = colors.HexColor("#315540")
LINE = colors.HexColor("#D3DED5")
PALE = colors.HexColor("#F0F5F1")
BODY = ParagraphStyle("Body", fontName="Arial", fontSize=10.7, leading=15.5, alignment=TA_LEFT, textColor=INK)

def para(text, y, x=MARGIN, width=TEXT_WIDTH, style=BODY):
    paragraph = Paragraph(text, style)
    _, height = paragraph.wrap(width, HEIGHT)
    paragraph.drawOn(C, x, y - height)
    return y - height - 10

def heading(text, y):
    C.setFillColor(INK)
    C.setFont("ArialBold", 15)
    C.drawString(MARGIN, y - 15, text)
    return y - 26

def page_begin(section):
    C.setFillColor(GREEN)
    C.setFont("ArialBold", 10)
    C.drawString(MARGIN, HEIGHT - 45, "УЧЕБНАЯ ПРАКТИКА / ДНИ 2–4")
    C.setFont("Arial", 10)
    C.drawRightString(WIDTH - MARGIN, HEIGHT - 45, section)
    return HEIGHT - 63

def page_end(number):
    C.setStrokeColor(LINE)
    C.line(MARGIN, 41, WIDTH - MARGIN, 41)
    C.setFillColor(MUTED)
    C.setFont("Arial", 9)
    C.drawString(MARGIN, 27, "FR3JB · мини-вики Far Cry 3")
    C.drawRightString(WIDTH - MARGIN, 27, str(number))
    C.showPage()

def mockup(filename, label, x, y, width, height):
    C.setFillColor(PALE)
    C.roundRect(x, y, width, height, 5, stroke=0, fill=1)
    image = ImageReader(str(DESIGN / "previews" / filename))
    iw, ih = image.getSize()
    factor = min((width - 12) / iw, (height - 27) / ih)
    C.drawImage(image, x + (width - iw * factor) / 2, y + 21 + (height - 27 - ih * factor) / 2,
                iw * factor, ih * factor)
    C.setFillColor(MUTED)
    C.setFont("Arial", 8.5)
    C.drawCentredString(x + width / 2, y + 7, label)

y = page_begin("Визуальное проектирование")
C.setFillColor(INK)
C.setFont("ArialBold", 33)
C.drawString(MARGIN, y - 34, "Джейсон Броди")
C.setFont("Arial", 15)
C.setFillColor(MUTED)
C.drawString(MARGIN, y - 57, "Макеты и прототип мини-вики Far Cry 3")
y = para("Подготовлены история из трёх эпизодов, галерея, три гайда, схема островов с метками "
         "и обратная связь. В каждом гайде есть цель, порядок действий, подсказка и переход к месту на карте.", y - 76)
y = heading("Цвет, шрифты и изображения", y - 5)
y = para("Тёмная зелень напоминает о джунглях, янтарный цвет выделяет действия и активные метки. "
         "Для заголовков выбран Manrope, для текста и элементов управления — Inter. "
         "Портрет и пейзажи подготовлены в ImageGen и сжаты в WebP. Карта нарисована как схема без масштаба.", y)
y = para('<link href="https://www.ubisoft.com/en-us/game/far-cry/far-cry-3" color="#315540">Ubisoft</link>, '
         '<link href="https://store.steampowered.com/app/220240/" color="#315540">Steam</link> и '
         '<link href="https://www.firewatchgame.com/" color="#315540">Campo Santo</link> использованы как визуальные референсы. '
         'В оформлении учтены тропический свет, глубина пейзажа и контраст тёплого акцента с тёмным фоном.', y)
y = heading("Адаптивные макеты", y - 3)
y = para("На 1440 px карта и список меток стоят рядом. На 820 px список переносится под карту. "
         "На 390 px портрет находится над текстом, а хронология, галерея и список меток идут в одну колонку. "
         "Меню на всех размерах открывается слева поверх текущего раздела.", y)
preview_height = 232
for args in [("desktop.jpg", "Десктоп · 1440 px", MARGIN, y - preview_height, 220, preview_height),
             ("tablet.jpg", "Планшет · 820 px", MARGIN + 230, y - preview_height, 160, preview_height),
             ("mobile.jpg", "Телефон · 390 px", MARGIN + 400, y - preview_height, TEXT_WIDTH - 400, preview_height)]:
    mockup(*args)
assert y - preview_height > 48
page_end(1)

y = page_begin("Прототип и проверка")
y = heading("Интерактивные сценарии", y)
y = para("Кнопка «Узнать больше» ведёт к биографии. Галерея открывает увеличенное изображение и даёт "
         "переключать снимки. Гайды и карта связаны в обе стороны. В форме показаны пустое поле, фокус, "
         "ошибка и подтверждение демонстрационной отправки.", y)
y = heading("Подготовка к импорту в Figma", y - 3)
y = para("Повторяющиеся кнопки, карточки и пункты списка описаны как компоненты. Для кнопок и полей "
         "подготовлены варианты состояний с Auto Layout. Для трёх ширин заданы стартовые кадры и связи "
         "между экранами. Форму в Figma можно показать переходом от пустого поля к примеру заполнения.", y)
y = para("При упаковке материалов понадобился отдельный формат изображений: для браузера оставлен WebP, "
         "а импортёр Figma получает JPEG. При импорте редактор отклонил переходы на уже открытые кадры. "
         "Эти переходы удалены, после чего все три страницы успешно созданы. Доступ по ссылке открыт на просмотр.", y)
y = heading("Техническая проверка", y - 3)
y = para("В Chrome и Edge при 320, 390, 768, 820, 1200 и 1440 px пройдены переходы между разделами, "
         "открытие и закрытие меню, переход от гайда к метке и обратно, галерея, обработка пустых полей "
         "и неверного email. Дополнительно проверены кнопка браузера «Назад» и отсутствие горизонтальной прокрутки.", y)
y = para("В режиме Present в Figma проверены боковое меню, переход от метки к гайду, плавная прокрутка "
         "к биографии, увеличение и переключение снимков, ошибка пустой формы и подтверждение демо-отправки. "
         "Движение листьев за мышью доступно в браузерном прототипе.", y)
y = heading("Мини-юзабилити", y - 3)
y = para("Подготовлены три задания для 1–2 одногруппников. Они проверяют поиск биографии, просмотр галереи "
         "с переходом к гайду через карту и отправку отзыва после исправления ошибки. Наблюдения участников "
         "пока не собраны.", y)
y = para("В протоколе предусмотрены поля для первого клика, пауз, возвратов и подсказок. Если участники "
         "пропустят галерею или форму, стоит проверить заметность ссылок. Если они перепутают метки, "
         "стоит уточнить подписи и повторить сценарий.", y)
y = heading("Замечание ревьюера", y - 3)
y = para("Ревьюер предложил добавить больше анимаций. В план доработки вошли плавное появление карточек "
         "при прокрутке, короткие переходы между снимками в галерее и анимация выбора метки на карте. "
         "При включённой настройке уменьшенного движения изменения будут отображаться сразу.", y)
y = para('<link href="https://www.figma.com/design/aC6sHPiiwXVCBjo3ybBvZv/FR3JB?node-id=2-2088" color="#315540">Макеты Figma</link> · '
         '<link href="https://www.figma.com/proto/aC6sHPiiwXVCBjo3ybBvZv/FR3JB?node-id=2-2088" color="#315540">Прототип Figma</link> · '
         '<link href="https://github.com/F4aqkk/FR3JB" color="#315540">Репозиторий FR3JB</link> · '
         '<link href="https://github.com/F4aqkk/FR3JB/blob/main/design/usability.md" color="#315540">сценарии и протокол</link>', y - 8)
assert y > 48
page_end(2)
C.save()

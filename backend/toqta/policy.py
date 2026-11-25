"""Политика реакций: пороги, явные ограничители и адресный контент под тип схемы.

Это правила, а не ML. Модель даёт вероятность и тип схемы, политика решает, что делать.
"""

from __future__ import annotations

from . import config

LEVELS = ["allow", "warn", "hold", "block"]
LEVEL_LABELS = {"allow": "Пропустить", "warn": "Предупредить", "hold": "Пауза", "block": "Остановить"}


def level_for(risk: float, thresholds: dict | None = None) -> str:
    t = thresholds or config.THRESHOLDS
    if risk >= t["block"]:
        return "block"
    if risk >= t["hold"]:
        return "hold"
    if risk >= t["warn"]:
        return "warn"
    return "allow"


def raise_to(level: str, minimum: str) -> str:
    return LEVELS[max(LEVELS.index(level), LEVELS.index(minimum))]


def guardrails(f: dict, recipient_confirmed: bool) -> list[dict]:
    """Явные правила поверх модели. Могут только повысить ступень."""
    rules = []
    if recipient_confirmed:
        rules.append({"id": "confirmed_recipient", "text": "Получатель подтверждён аналитиком как мошеннический счёт", "min_level": "block"})
    if f["call_active"] and f["remote_access_app"] and f["recipient_new"]:
        rules.append({"id": "call_remote_new", "text": "Звонок, удалённый доступ и новый получатель одновременно", "min_level": "hold"})
    return rules


# Вопросы на ступени «Пауза». escalate=True: ответ повышает ступень до «Остановить».
# Ответы никогда не понижают ступень: жертву часто заранее учат, что отвечать.
CONTENT: dict[str, dict] = {
    "safe_account": {
        "warn_title": "Похоже на звонок от мошенников",
        "warn_body": "Сотрудники банка и полиции никогда не просят переводить деньги на «безопасный» или «резервный» счёт. Такого счёта не существует.",
        "checks": [
            "Вам звонят и торопят с переводом?",
            "Вам сказали, что деньги в опасности или на вас оформляют кредит?",
            "Реквизиты продиктовали по телефону?",
        ],
        "questions": [
            {"id": "q1", "text": "Вам сейчас звонят и просят перевести деньги?", "options": [{"id": "yes", "text": "Да, звонят", "escalate": True}, {"id": "no", "text": "Нет", "escalate": False}]},
            {"id": "q2", "text": "Вам сказали, что ваши деньги в опасности и их нужно перевести на защищённый счёт?", "options": [{"id": "yes", "text": "Да", "escalate": True}, {"id": "no", "text": "Нет", "escalate": False}]},
            {"id": "q3", "text": "Звонивший представился сотрудником банка, полиции или КНБ?", "options": [{"id": "yes", "text": "Да", "escalate": True}, {"id": "no", "text": "Нет", "escalate": False}]},
        ],
        "block_title": "Положите трубку",
        "block_body": "Перевод остановлен, деньги остаются на вашем счёте. Вам звонят мошенники: банк никогда не просит переводить деньги на «безопасный счёт». Завершите разговор. Сотрудник банка перезвонит вам с официального номера, указанного на обороте вашей карты.",
        "analyst": "Связаться с клиентом по официальному каналу. Проверить получателя и связанные счета на признаки кольца дропов. При подтверждении пометить счёт получателя.",
    },
    "account_takeover": {
        "warn_title": "Вход с нового устройства",
        "warn_body": "Мы заметили вход с нового устройства и необычный перевод. Если это не вы, отмените операцию.",
        "checks": [
            "Вы входили в приложение с нового телефона?",
            "Вы меняли пароль за последние сутки?",
        ],
        "questions": [
            {"id": "q1", "text": "Вы сейчас входили в приложение с нового телефона?", "options": [{"id": "me", "text": "Да, это я", "escalate": False}, {"id": "not_me", "text": "Нет, это не я", "escalate": True}]},
            {"id": "q2", "text": "Вы меняли пароль или номер телефона за последние 24 часа?", "options": [{"id": "yes", "text": "Да, менял(а) сам(а)", "escalate": False}, {"id": "no", "text": "Нет", "escalate": True}]},
        ],
        "block_title": "Перевод остановлен, вход заблокирован",
        "block_body": "Похоже, в ваш аккаунт вошёл посторонний. Перевод остановлен, сессия на новом устройстве завершена. Для восстановления доступа обратитесь в банк по официальному номеру с обратной стороны карты.",
        "analyst": "Заблокировать сессию нового устройства, сбросить доступ, проверить источник смены пароля (SIM, фишинг).",
    },
    "prepayment": {
        "warn_title": "Предоплата незнакомцу",
        "warn_body": "Получатель новый, его счёт открыт недавно, и деньги на нём быстро уходят дальше. Так часто выглядят фальшивые объявления об аренде и продаже.",
        "checks": [
            "Вы видели квартиру или товар лично?",
            "Вас торопят, говоря о других покупателях?",
            "Вас попросили перейти с сайта объявлений в мессенджер?",
        ],
        "questions": [
            {"id": "q1", "text": "Продавец торопит и говорит, что есть другие желающие?", "options": [{"id": "yes", "text": "Да", "escalate": True}, {"id": "no", "text": "Нет", "escalate": False}]},
            {"id": "q2", "text": "Вас попросили перейти с сайта объявлений в мессенджер?", "options": [{"id": "yes", "text": "Да", "escalate": True}, {"id": "no", "text": "Нет", "escalate": False}]},
        ],
        "block_title": "Перевод остановлен",
        "block_body": "Получатель связан со счетами, на которые поступали жалобы. Не переводите предоплату до личной встречи.",
        "analyst": "Проверить счёт получателя на признаки дропа, сопоставить с жалобами по объявлениям.",
    },
    "investment": {
        "warn_title": "Похоже на инвестиционную схему",
        "warn_body": "Получатель похож на «брокера» без лицензии. Мошенники обещают высокий доход и просят пополнять счёт снова и снова.",
        "checks": [
            "Вам обещают гарантированный доход?",
            "Вам помогали установить «торговый терминал»?",
            "Вывести «прибыль» можно только после новой оплаты?",
        ],
        "questions": [
            {"id": "q1", "text": "Вам обещают гарантированный или очень высокий доход?", "options": [{"id": "yes", "text": "Да", "escalate": True}, {"id": "no", "text": "Нет", "escalate": False}]},
            {"id": "q2", "text": "Вам помогали установить приложение или «торговый терминал»?", "options": [{"id": "yes", "text": "Да", "escalate": True}, {"id": "no", "text": "Нет", "escalate": False}]},
        ],
        "block_title": "Перевод остановлен",
        "block_body": "Получатель похож на фиктивную инвестиционную платформу. Проверьте наличие лицензии у брокера в реестре регулятора до любого перевода.",
        "analyst": "Сверить получателя с реестром лицензий, проверить историю пополнений клиента.",
    },
    "relative": {
        "warn_title": "Проверьте, что пишет родственник",
        "warn_body": "Имя владельца счёта не совпадает с тем, кому вы переводите. Мошенники пишут от имени родственников с новых номеров и просят срочно помочь.",
        "checks": [
            "Вы созвонились с родственником по его старому номеру?",
            "Просьба пришла с нового номера или в мессенджере?",
        ],
        "questions": [
            {"id": "q1", "text": "Вы созвонились с родственником по его привычному номеру?", "options": [{"id": "yes", "text": "Да, созвонились", "escalate": False}, {"id": "no", "text": "Нет", "escalate": True}]},
            {"id": "q2", "text": "Просьба пришла с нового номера или в мессенджере?", "options": [{"id": "yes", "text": "Да", "escalate": True}, {"id": "no", "text": "Нет", "escalate": False}]},
        ],
        "block_title": "Перевод остановлен",
        "block_body": "Счёт получателя принадлежит другому человеку и связан с подозрительными переводами. Позвоните родственнику по привычному номеру.",
        "analyst": "Проверить получателя по графу, связаться с клиентом.",
    },
}


def intervention(level: str, typology: str) -> dict | None:
    if level == "allow":
        return None
    c = CONTENT[typology]
    base = {"level": level, "typology": typology}
    if level == "warn":
        return {**base, "title": c["warn_title"], "body": c["warn_body"], "checks": c["checks"]}
    if level == "hold":
        return {
            **base,
            "title": c["warn_title"],
            "body": f"{c['warn_body']} Перевод удержан на {config.COOLING_OFF_MIN} минут. Ответьте на вопросы, это займёт несколько секунд.",
            # Признак escalate на клиент не уходит: иначе мошенник мог бы подсказать жертве «правильные» ответы.
            "questions": [
                {"id": q["id"], "text": q["text"], "options": [{"id": o["id"], "text": o["text"]} for o in q["options"]]}
                for q in c["questions"]
            ],
            "cooling_off_min": config.COOLING_OFF_MIN,
        }
    return {**base, "title": c["block_title"], "body": c["block_body"]}


def apply_answers(level: str, typology: str, answers: dict[str, str]) -> tuple[str, list[str]]:
    """Возвращает новую ступень и тексты ответов, которые её повысили."""
    triggered = []
    for q in CONTENT[typology]["questions"]:
        chosen = answers.get(q["id"])
        for opt in q["options"]:
            if opt["id"] == chosen and opt["escalate"]:
                triggered.append(f"{q['text']} Ответ: {opt['text']}")
    new_level = raise_to(level, "block") if triggered else level
    return new_level, triggered


def analyst_note(typology: str) -> str:
    return CONTENT[typology]["analyst"]

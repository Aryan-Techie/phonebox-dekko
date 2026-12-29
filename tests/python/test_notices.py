"""What other apps say in a notification: from which of them the phone has it, and how much."""
import sys
import unittest
from types import SimpleNamespace
from unittest import mock

from helpers import ROOT

sys.path.insert(0, str(ROOT / "helper"))
from dekko_helper import notices, watcher  # noqa: E402


def chosen(**more):
    return {"enabled": True, "show": "title", "from": "picked", "apps": ["slack"], **more}


class WithApps(unittest.TestCase):
    """On a German computer with three apps, and something in the background that no menu shows."""

    def setUp(self):
        self.there = [SimpleNamespace(id=id, names=names, name=names[-1], is_shown=lambda shown=id != "org.example.daemon": shown)
                      for id, *names in (("com.slack.Slack", "Slack"), ("org.example.Calendar", "Kalender", "Calendar"), ("org.telegram.desktop", "Telegram"), ("org.example.daemon", "Daemon"))]
        self.apps = mock.Mock(known=lambda: self.there)
        self.apps.by_name.side_effect = lambda name: next((app for app in self.there if name in (app.id, app.name, app.name.lower() + "3")), None)      # "slack3" is its program
        patch = mock.patch.object(notices, "part", lambda name: {"apps": self.apps}[name])
        patch.start()
        self.addCleanup(patch.stop)


class Notes(WithApps):
    def test_how_much_goes_to_the_phone(self):
        slack = notices.number(self.there[0])
        for show, there in (("app", {}), ("title", {"title": "Maria", "body": "Lunch?", "open": False}), ("all", {"title": "Maria", "body": "Lunch?", "open": True})):
            note = notices.Notices(chosen(show=show)).note("Slack", "Maria", "Lunch?")
            self.assertEqual({key: value for key, value in note.items() if key != "id"}, {"kind": "app", "app": "Slack", "appId": slack, **there}, show)

    def test_what_an_app_is_called(self):
        picked, every = {"apps": ["telegram", "kalender"]}, {"from": "every", "apps": []}
        for name, id, called in (("", "org.telegram.desktop", "Telegram"),                          # those made with GTK leave their name out
                                 ("System Notifications", "org.telegram.desktop", "Telegram"),      # what KDE's portal says for an app in a sandbox
                                 ("Telegram Desktop", "org.telegram.desktop", "Telegram"), ("", "org.example.Calendar", "Kalender"), ("Calendar", "org.example.Calendar", "Calendar"),
                                 ("Telegram Desktop", "", "Telegram Desktop"), ("telegram3", "", "telegram3"), ("Telegram", "org.example.Nobody", "Telegram")):
            for more in (picked, {"apps": ["telegram", "calendar"]}, every):
                self.assertEqual(notices.Notices(chosen(**more)).note(name, "Maria", "Lunch?", id=id)["app"], called, (name, id, more))
        self.assertEqual(notices.Notices(chosen(apps=["telegram desktop"])).note("Telegram Desktop", "Maria", "", id="org.telegram.desktop")["app"], "Telegram", "picked by the name it gives")
        self.assertEqual(notices.Notices(chosen(show="app", **every)).note("", "Maria", "Lunch?", id="org.example.Calendar")["app"], "Kalender")
        self.assertEqual(notices.Notices(chosen(**picked)).note("calendar3", "Maria", "Lunch?")["app"], "calendar3", "it says the name of its program, and was picked by its own")
        for name, id in (("", "com.slack.Slack"), ("slack3", ""), ("", "org.example.Nobody"), ("System Notifications", ""), ("", "")):
            self.assertIsNone(notices.Notices(chosen(**picked)).note(name, "Maria", "Lunch?", id=id), "not one that was picked")

    def test_it_looks_for_an_app_once(self):
        """On Windows it takes a while to find out that there is none."""
        some = notices.Notices(chosen(**{"from": "every"}))
        for text in ("one", "two"):
            some.note("Script", text, "", id="org.example.Nobody")
        self.assertEqual([call.args for call in self.apps.by_name.call_args_list], [("org.example.Nobody",), ("Script",)])

    def test_from_which_apps(self):
        for more, taken in (({}, ["Slack"]), ({"apps": []}, []), ({"apps": ["sla", "TELE"]}, ["Slack", "Telegram Desktop"]), ({"from": "every", "apps": []}, ["Slack", "Telegram Desktop", "Bank"])):
            some = notices.Notices(chosen(**more))
            self.assertEqual([app for app in ("Slack", "Telegram Desktop", "Bank") if some.note(app, "Hello", "")], taken, more)
        self.assertIsNone(notices.Notices(chosen()).note("", "Slack is what it says it is", ""), "an app without a name is not one that was picked")
        self.assertIsNone(notices.Notices(chosen(**{"from": "every"})).note("", "", "only a text"))

    def test_a_program_without_a_name(self):
        every = {"from": "every", "apps": []}
        self.assertIsNone(notices.Notices(chosen(show="app", **every)).note("", "Maria", "Lunch?"), "her name is not the name of an app")
        self.assertEqual(notices.Notices(chosen(**every)).note("", "Maria", "Lunch?")["title"], "Maria")

    def test_the_same_one_shows_once(self):
        some = notices.Notices(chosen())
        with mock.patch.object(notices.time, "monotonic") as now:
            now.return_value = 100
            self.assertTrue(some.note("Slack", "Maria", "Lunch?"))
            self.assertIsNone(some.note("Slack", "Maria", "Lunch?"), "GNOME hands it on")
            self.assertTrue(some.note("Slack", "Maria", "Or dinner?"))
            now.return_value = 104
            self.assertIsNone(some.note("Slack", "Upload", "40 %", changes=True), "how far it has come")
            now.return_value = 120
            self.assertTrue(some.note("Slack", "Maria", "Lunch?"), "she asks again")
            now.return_value = 140
            self.assertTrue(some.note("Slack", "Maria", "2 messages", changes=True), "in the place of one long gone")
            self.assertLessEqual(len(some.said), 2, "it forgets what was said")

    def test_plain_words(self):
        for text, words in (("<b>Maria</b> &amp; Tom", "Maria & Tom"), ("I <3 it, 2 < 3 > 1", "I <3 it, 2 < 3 > 1"), ("one\n\n two<br/>three", "one two three"), ('<a href="https://example.com">here</a>', "here"),
                            (None, ""), ("ä" * 50, "ä" * 19 + "…")):
            self.assertEqual(notices.plain(text, 20) if text and len(text) == 50 else notices.plain(text, 200), words)


class Senders(WithApps):
    """Which app sent it, so that a tap on the phone can open it."""

    def test_by_its_id_or_else_by_its_name(self):
        slack, _, telegram, _ = map(notices.number, self.there)
        for id, name, there in (("com.slack.Slack", "Slack", slack), ("", "Slack", slack), ("slack_slack", "Slack", slack), ("org.telegram.desktop", "Telegram Desktop", telegram),
                                ("", "Slack notifier", None), ("org.example.Calendar", "Slack", None)):
            note = notices.Notices(chosen(apps=["slack", "telegram"])).note(name, "Maria", "Lunch?", id=id)
            self.assertEqual(note.get("appId"), there, (id, name))
        self.assertNotIn("appId", notices.Notices(chosen(**{"from": "every"})).note("Daemon", "Done", "", id="org.example.daemon"), "it would start a second one")

    def test_the_phone_has_a_number_and_gets_the_app_back_for_it(self):
        some = notices.Notices(chosen(apps=["slack", "telegram"]))
        numbers = [notices.number(app) for app in self.there]
        self.assertEqual(len(set(numbers)), 4)
        self.assertTrue(all(0 < number < 2 ** 32 for number in numbers))
        self.assertEqual([app and app.name for app in map(some.by_number, numbers)], ["Slack", None, "Telegram", None], "only an app the phone may hear from")
        self.assertIsNone(some.by_number(1))
        self.assertIsNone(notices.Notices(chosen(enabled=False)).by_number(numbers[0]))
        every = notices.Notices(chosen(**{"from": "every", "apps": []}))
        self.assertEqual([app and app.name for app in map(every.by_number, numbers)], ["Slack", "Calendar", "Telegram", None], "only what is in the menu of apps")
        self.assertEqual(notices.Notices(chosen(apps=["kalender"])).by_number(numbers[1]).name, "Calendar", "picked by the name it has here")


class PassedOn(WithApps):
    def told(self, online=True, locked=False, quiet=False):
        here = mock.Mock(phone_online=online, notices=notices.Notices(chosen()))
        with mock.patch.object(watcher, "system") as system:
            system.is_locked.side_effect = OSError if locked is None else lambda _: locked
            system.quiet.return_value = quiet
            watcher.Watcher.pass_on(here, "Slack", "Maria", "Lunch?", False, "com.slack.Slack")
        return here.agent

    def test_phonebox_does_not_keep_it(self):
        agent = self.told()
        self.assertEqual([call[0] for call in agent.method_calls], ["push", "request"], "taken back right after it was sent")
        self.assertEqual(agent.push.call_args.args[1]["title"], "Maria")
        agent.request.assert_called_once_with("push/dekko-notify", "DELETE")

    def test_nobody_who_should_not_reads_it(self):
        for more in ({"online": False}, {"locked": True}, {"locked": None}, {"quiet": True}):
            self.assertEqual(self.told(**more).method_calls, [], more)
        self.assertTrue(self.told(quiet=None).push.called, "a computer that cannot say whether it is quiet")


if __name__ == "__main__":
    unittest.main()

"""What other apps say in a notification: from which of them the phone has it, and how much."""
import sys
import unittest
from unittest import mock

from helpers import ROOT

sys.path.insert(0, str(ROOT / "helper"))
from dekko_helper import notices, watcher  # noqa: E402


def chosen(**more):
    return {"enabled": True, "show": "title", "from": "picked", "apps": ["slack"], **more}


class Notes(unittest.TestCase):
    def test_how_much_goes_to_the_phone(self):
        for show, there in (("app", {}), ("title", {"title": "Maria", "body": "Lunch?", "open": False}), ("all", {"title": "Maria", "body": "Lunch?", "open": True})):
            note = notices.Notices(chosen(show=show)).note("Slack", "Maria", "Lunch?")
            self.assertEqual({key: value for key, value in note.items() if key != "id"}, {"kind": "app", "app": "Slack", **there}, show)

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


class PassedOn(unittest.TestCase):
    def told(self, online=True, locked=False, quiet=False):
        here = mock.Mock(phone_online=online, notices=notices.Notices(chosen()))
        with mock.patch.object(watcher, "system") as system:
            system.is_locked.side_effect = OSError if locked is None else lambda _: locked
            system.quiet.return_value = quiet
            watcher.Watcher.pass_on(here, "Slack", "Maria", "Lunch?")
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

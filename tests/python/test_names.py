"""Every name a file uses is made somewhere in it. A function that was tidied away while one call to it stayed is found here,
and not on somebody's computer."""
import ast
import builtins
import unittest

from helpers import ROOT


def missing(text):
    tree, made, used = ast.parse(text), {*dir(builtins), "__file__"}, []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            made.add(node.name)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            made.update((name.asname or name.name).split(".")[0] for name in node.names)
        elif isinstance(node, ast.arg):
            made.add(node.arg)
        elif isinstance(node, ast.ExceptHandler) and node.name:
            made.add(node.name)
        elif isinstance(node, ast.Name):
            made.add(node.id) if not isinstance(node.ctx, ast.Load) else used.append((node.lineno, node.id))
    return [f"line {line}: {name}" for line, name in used if name not in made]


class Names(unittest.TestCase):
    def test_none_is_missing(self):
        files = [file for folder in ("src", "helper", "tools", "tests") for file in (ROOT / folder).rglob("*.py")]
        self.assertGreater(len(files), 50)
        self.assertEqual({str(file.relative_to(ROOT)): found for file in files if (found := missing(file.read_text(encoding="utf-8")))}, {})

    def test_it_would_be_found(self):
        self.assertEqual(missing("def a(b):\n    return b + c\n"), ["line 2: c"])


if __name__ == "__main__":
    unittest.main()

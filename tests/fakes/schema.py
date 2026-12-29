"""As much of JSON Schema as docs/schemas uses, so that no library is needed. A word it does not know is an error."""
import re

TYPES = {"object": dict, "array": list, "string": str, "boolean": bool, "null": type(None)}
SAID = {"$schema", "$id", "$defs", "title", "description", "default"}


def is_type(value, name):
    if name in ("integer", "number"):
        return isinstance(value, int if name == "integer" else (int, float)) and not isinstance(value, bool)
    return isinstance(value, TYPES[name])


def problems(value, schema, root=None, where="it"):
    """Every place at which the value does not fit."""
    root = root or schema
    found = []

    def need(ok, what):
        if not ok:
            found.append(f"{where}: {what}")

    def inside(part, rule, place):
        found.extend(problems(part, rule, root, place))
    for word, rule in schema.items():
        if word in SAID or word in ("properties", "additionalProperties") and not isinstance(value, dict):
            continue
        if word == "$ref":
            inside(value, root["$defs"][rule.rpartition("/")[2]], where)
        elif word == "type":
            need(any(is_type(value, name) for name in ([rule] if isinstance(rule, str) else rule)), f"is not {rule}")
        elif word in ("enum", "const"):
            need(any(value == one and isinstance(value, bool) == isinstance(one, bool) for one in (rule if word == "enum" else [rule])), f"is not one of {rule}")      # in Python 1 is true
        elif word in ("anyOf", "oneOf"):
            fits = sum(not problems(value, one, root) for one in rule)
            need(fits == 1 or (word == "anyOf" and fits), f"fits {fits} of {word}")
        elif word == "pattern":
            need(not isinstance(value, str) or re.search(rule, value), f"does not look like {rule}")
        elif word in ("minLength", "maxLength", "minItems", "maxItems", "minimum", "maximum"):
            kind = {"Length": str, "Items": list}.get(word[3:], (int, float))
            if isinstance(value, kind) and not isinstance(value, bool):
                size = value if word in ("minimum", "maximum") else len(value)
                need(size >= rule if word.startswith("min") else size <= rule, f"{word} {rule}")
        elif word == "items":
            for i, part in enumerate(value if isinstance(value, list) else []):
                inside(part, rule, f"{where}[{i}]")
        elif word == "properties":
            for name in value.keys() & rule.keys():
                inside(value[name], rule[name], f"{where}.{name}")
        elif word == "additionalProperties":
            need(rule or value.keys() <= schema["properties"].keys(), f"has more than {sorted(schema['properties'])}")
        elif word == "required":
            need(not isinstance(value, dict) or value.keys() >= set(rule), f"needs {rule}")
        elif word == "dependentRequired":
            need(not isinstance(value, dict) or all(value.keys() >= set(more) for name, more in rule.items() if name in value), f"{rule}")
        else:
            raise ValueError(f"tests/fakes/schema.py does not know {word}")
    return found

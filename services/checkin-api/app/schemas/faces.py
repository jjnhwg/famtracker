from typing import Literal

from pydantic import BaseModel

# The doodle face from the "Build your face" design. Each part is a named
# option (not a list index), so reordering options never changes anyone's face.
# The frontend draws them: frontend/src/components/Face.tsx has the same names.


class Face(BaseModel):
    hair: Literal["short", "spiky", "long", "bun", "curly", "bald"] = "spiky"
    hairColor: Literal["black", "brown", "blonde", "red", "gray"] = "black"
    glasses: Literal["none", "round", "square", "shades"] = "none"
    extra: Literal["none", "mustache", "beard", "freckles"] = "none"
    hat: Literal["none", "cap", "beanie"] = "none"
    bg: Literal["peach", "pink", "lilac", "sky", "mint", "butter", "teal", "orange"] = "teal"

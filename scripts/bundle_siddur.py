"""Prepare the scanned pages of the supplied Chabad siddur for offline reading."""
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile
import urllib.request

SOURCE = "https://oived.com/SiddurTehilasHashem.pdf"
DIGEST = "aeb66db4ad45b812b43ff3d1ecd49df9bf95b41156f812874b848b1d529086fb"


def bundle_siddur():
    with tempfile.TemporaryDirectory() as work:
        try:
            import pymupdf
        except ImportError:
            subprocess.run([sys.executable, "-m", "pip", "install", "--target", work,
                            "PyMuPDF==1.26.5"], check=True)
            sys.path.insert(0, work)
            import pymupdf
        with urllib.request.urlopen(SOURCE, timeout=90) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != DIGEST:
            raise ValueError("Siddur edition changed. Verify the prayer page references.")
        target = Path("web/siddur")
        target.mkdir(exist_ok=True)
        with pymupdf.open(stream=data, filetype="pdf") as book:
            if len(book) != 137:
                raise ValueError("Unexpected number of pages")
            for number, page in enumerate(book, 1):
                # Each scanned page is one indexed image. Preserve its native resolution.
                image, = page.get_images()
                image_data = book.extract_image(image[0])
                if image_data["ext"] != "png":
                    raise ValueError("Unexpected scan format")
                (target / f"{number}.png").write_bytes(image_data["image"])
        print("Prepared 137 pages from Siddur Tehilas Hashem")

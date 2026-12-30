"""Build an optional Excel add-in and verify every embedded VBA module offline."""
import argparse
from contextlib import chdir
from pathlib import Path
from struct import pack
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile, ZIP_DEFLATED
import sys

import xlsxwriter
from ms_ovba.__main__ import main as compile_project
from ms_ovba_compression.ms_ovba import MsOvba
from oletools.olevba import VBA_Parser

ROOT = Path(__file__).resolve().parent


def literals(self, data):
    # MS-OVBA 2.4.1. Raw full chunks and a literal-only tail avoid the
    # compiler's faulty back references. Check recovered text after packing.
    out = bytearray(b'\x01')
    for start in range(0, len(data), 4096):
        block = data[start:start + 4096]
        if len(block) == 4096:
            out += b'\xff\x3f' + block
        else:
            tail = b''.join(b'\0' + block[i:i+8] for i in range(0,len(block),8))
            if len(tail) > 4096:
                raise ValueError("Literal tail too large. Adjust the VBA module length.")
            out += pack('<H', 0xb000 | (len(tail)-1)) + tail
    return bytes(out)


def build():
    source = (ROOT/'OpenAudit.bas').read_text(encoding='ascii')
    Path('OpenAudit.bas').write_text(source,encoding='ascii')
    # Run the compiler in a fresh build venv. Its blank class templates
    # normally accumulate .new files on repeated builds, so use private copies.
    import ms_ovba.__main__ as compiler
    blanks = Path(compiler.__file__).parent/'blank_files'
    Path('blank_files').mkdir()
    for name in ('Sheet1.cls','ThisWorkbook.cls'):
        Path('blank_files', name).write_bytes((blanks/name).read_bytes())
    compiler.__file__ = str(Path('__main__.py').absolute())
    MsOvba.compress = literals
    sys.argv = ['ms-ovba','.']
    compile_project()
    with xlsxwriter.Workbook('base.xlsm') as book:
        book.set_vba_name('ThisWorkbook')
        book.add_worksheet('Sheet1').set_vba_name('Sheet1')
        if book.add_vba_project('vbaProject.bin') != 0:
            raise ValueError('Missing VBA project')
    ribbon = (ROOT/'ribbon.xml').read_bytes()
    output = Path('OpenAudit.xlam')
    with ZipFile('base.xlsm') as original, ZipFile(output,'x',ZIP_DEFLATED) as dest:
        for part in original.namelist():
            data = original.read(part)
            if part == '[Content_Types].xml':
                data = data.replace(b'excel.sheet.macroEnabled', b'excel.addin.macroEnabled')
                assert b'excel.addin.macroEnabled.main+xml' in data
            if part == '_rels/.rels':
                rel = b'<Relationship Id="oaRibbon" Type="http://schemas.microsoft.com/office/2006/relationships/ui/extensibility" Target="customUI/customUI.xml"/>'
                data = data.replace(b'</Relationships>',rel+b'</Relationships>')
                assert rel in data
            dest.writestr(part,data)
        dest.writestr('customUI/customUI.xml',ribbon)
    project = VBA_Parser(str(output))
    modules = {m:s.replace('\r','') for _,_,m,s in project.extract_macros()}
    project.close()
    assert set(modules)=={'Sheet1.cls','ThisWorkbook.cls','OpenAudit.bas'}
    assert modules['OpenAudit.bas']==source
    for cls in ['Sheet1.cls','ThisWorkbook.cls']:
        assert all(line.startswith('Attribute VB_') for line in modules[cls].splitlines() if line)
    buttons = ElementTree.fromstring(ribbon).findall('.//{*}button')
    assert len(buttons)==5
    for button in buttons:
        assert 'Public Sub '+button.attrib['onAction']+'(' in source
    with ZipFile('Excel.zip','x',ZIP_DEFLATED) as dest:
        dest.write(output)
        for name in ['README.md','OpenAudit.bas','ribbon.xml','requirements.txt','build.py','NOTICE.md','Test-Refresh.ps1']:
            dest.write(ROOT/name,name)
        dest.write(ROOT.parent/'LICENSE','LICENSE')
    return Path('Excel.zip').read_bytes()


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('-o','--output',type=Path,required=True)
    args = parser.parse_args()
    with TemporaryDirectory() as temp, chdir(temp):
        result=build()
    with args.output.open('xb') as dest:
        dest.write(result)
    print("Add-in verified against VBA source and five ribbon commands.")

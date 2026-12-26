# Tests

End-to-end tests: each page opens the app in an iframe on sample data, clicks through a flow and checks
the screens and the saved data. Dropbox is blocked, so nothing leaves the computer.

They run only on the local test server (`localhost`); on the published site they stop at once.

## Run them (Windows)

1. Start the test server from the repository root and leave it running:
   `powershell -ExecutionPolicy Bypass -File tests\serve.ps1`
2. In another terminal run all the tests, or some of them:
   `powershell -ExecutionPolicy Bypass -File tests\runall.ps1`
   `powershell -ExecutionPolicy Bypass -File tests\runall.ps1 -Tests "test3,test19"`

Each line shows how many checks passed; failures are printed in full. Needs Google Chrome.
`test2b` is sometimes slow and may need a second run.

## Files

- `setup.html`, `setup3.html`: write the sample data (setup3: sets, wishlist, notes) into the browser.
- `test2b` … `test19`: one flow each (adding sets, status flows, wishlist, inventory ids, decimal separator,
  notes, currencies, …). The first comment in each file says what it checks.
- `serve.ps1`: the local web server. `runall.ps1`: runs the pages in headless Chrome.

var a = "x";
var   b = [1,2,
3];
function f() { var c = a + b; return c }
async function main(g) {
  for await (const v of g()) { console.log(v, f()) }
}
main(async function* () { yield 1 });

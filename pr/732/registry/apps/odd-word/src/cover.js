/* 谁是卧底 / Odd Word: the cover, 156 x 156 picture pixels in the four tones (0 paper, 1 mid, 2 dark, 3 ink), four to a
   byte (the first in the lowest bits), base64. Drawn for the app by ChatGPT from a prompt the owner gave it (2026-12-22),
   then reduced to this grid by a tone vote per cell, and the lamp's cord cut where the title stands; original characters,
   no lettering. */
var OW_COVER = (function () {
  var B64 = "/////////////////////////+v//////////////////////////////////////////////////+v/////////////////////////////////////////" +
    "/////////+v/////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "/////////////////////////////////////////////////////////////////////////////////////6r/////////////////////////////////" +
    "/////////////////6r+/////////////////////////////////////////////////6r/////////////////////////////////////////////////" +
    "q6rq//////////////////////////////////////////////+/qqqq+v////////////////////////////////////////////+qqqqq6v//////////" +
    "//////////////////////////////////+qqqqqqv///////////////////////////////////////////6+qqqqqqvr/////////////////////////" +
    "/////////////////6uqqqqqqur//////////////////////////////////////////6uqqqqqqqr/////////////////////////////////////////" +
    "/6uqqqqqqqr/////////////////////////////////////////v6qqqqqqqqr+////////////////////////////////////////v6qqqqqqqqr+////" +
    "////////////////////////////////////r6qqqqqKqqr6////////////////////////////////////////DwAAAAAAAADw////////////////////" +
    "////////////////////rxIAAAAAAID6////////////////////////////////////////r6qqCgCAqqr6////////////////////////////////////" +
    "////q6qqCgCgqqrq//////////////////////////////////////+/qqqqqqqqqqqq//////////////////////////////////////+vqqqqqqqqqqqq" +
    "+v////////////////////////////////////+vqqqqqqqqqqqq+v////////////////////////////////////+qqqqqqqqqqqqq6v//////////////" +
    "/////////////////////7+qqqqqqur/qqqqqv///////////////////////////////////6+qqqqqqur/qqqqqv7/////////////////////////////" +
    "/////6+qqqqq+v//r6qqqvr//////////////////////////////////6qqqqrq/////6uqqur/////////////////////////////////v6qqqqr+////" +
    "//+rqqr///////////////////////////+/6v//r6qqqv7///////+rqqr+//////////////////////////+/6v//q6qqqv7///////+qqqr+////////" +
    "//////////////////+rqqqqqqqqqvr///////+rqqrq/////////////////////////7qqqqr6r6qqqvr///////+vqqqq/6+q/v//////////////////" +
    "/6qqqqqqr6qqqv7///////+vqqqq/6+q/v///////////////////6qqqqqqvqqqqv7//////P+vqqqq/qqqqv7/////////////////q6qqquqr6qqqqv//" +
    "/w8P8P+/qqqqq6qqqur///////////////+/qqqqqqqr6quq6v///88P8P+/qqrqq6qqqqr///////////////+/qqqqqqqvqquq6v//88ADwP+/qqr6qqqq" +
    "qqr6////////////8P//qqqq+qrzqquqqv4fAAAAAPyvqqquqqqqqqrq///w////////8P+/qqqq+urA6quqqv4PAAAA/PCvqqqvqvq+qqrq///w////////" +
    "w/+/qqqqOvoA66uqqvrP/wDAD/Crqqqrqr6+qqrq/z/8///////8z/+vquqrPjzwvKqqqv4P8A/8APCvqqqr6rO+qqrq/z//8P/////wz/+vquqrDwA8vKqq" +
    "qg4PAADA/zCsquqq/rCzqqqq/w//8P/////zD/+vqur+8wMAv6qqqg4PwAMA/DCsquqqPrDzqqqq/s8//P/////P///vqroOAAD88Kqqqg4AwAMA/ACsqurq" +
    "D7Dzqq6q/v8P//////8/////qroO/D8M46qqqg4AwAMA/ACsqurqDMDDq66q/v/z////////////6r8PD/AP46qqqjoAAAAAADCrqur68MADr66q/v//////" +
    "///////q+v//A/MM46qqqvoPAAAAAPCqqur7wAPAvb6qvv7//////////7/qO/D8A/M88Kqqqv8PAAAAALCqqqr7PwA88L6qvv7//////////6+qP8DAA/Pw" +
    "v6qq6qs+AAAAAPyrqqo7/AAAwL+quvr//////////6uqPgAAAzwAsKqquqr6AAD/AKuvqqo7PAD/D7yruur//////////6rqPwAA/A8AsKqqvqr6A/AAw6u+" +
    "qqo/PAA8DLyruqr/////////v6r6+gAAAAAAsKqqr6rqDzwA/Kq+quo+PAA8APyr6qr+////////q6q+6v8AAAAArKr6q66q/g8AsKr6qro+AAA8AAyvqqv6" +
    "////////q6qvqvoAAMAPrKr+q7qq+gMAsKr6qro+AAAAAACvqq/6////////qvqvquoPAPADq6r+q/qq+gMAv6r6qq4+AAAAAACvqq6q//////+q+v+rqqo/" +
    "AMD/r6r+q+qr6gPwq776qq7qAAAAAMD/q776/////6+q/+urqqr+D8AAv6r+qqqr+g/wqr76qq7qAw8AAP//r7qq+v///6/qq+r7/6rq//8D7Kr+qqqv+j+8" +
    "qr76qq7rAz8AwKuuv7qqqv7//6qvqqqqqr+q9z4A4Kv+qqq//v+vqvr6qq77DjwA/Kuv+rr+qur//+qrqqqqquqrvj4A8Kv+qqr++/+rqvrqq7q7+gPw/+qr" +
    "6r/+/+r///qr/v+/quq/uv8D8Kv+qqr++v+rqvrqr/q/6v///+qr6r/+/+r///r6////v6r6//sA8K/+quq/6v+rqvrqr+qvrj8AvPqqqq/+/6r/r/r/////" +
    "/6/qq+sD8L7+q7qqqv+rqurqr6qurv4Av76qqq7//6v/6////////6/qq6sPsL7+q66q6v+qqurqr6qvvv7Ar76qqr7//6v/6////////6vqq6s+r/r+q6+q" +
    "+v+qqurqr+qrvv7/r6/qqr7//6v/qv///////6vqq6v+q/r+////////////r+r7////r6r6qvr//6v/qv///////6/qq6uuqv//q6qqqqqqqqr6/+8/APz/" +
    "/6r6+v+v/6v/6v///////6+qqqr//6+qqqqqqqqqqqqqqv4PDPA/wKv6+qqu+q//6v//////z7+qqqr//6uqqqqqqqqqqqqqqv7PzPAPwK/qr6qq+r//6v//" +
    "////z6+q+v+qqqqqqqqqCgCAqqqqqqr+z/APALz+q6qqqv7/+v//////A6vq/6qqqqqqqqqqCqiAqqqqqqqq/v/PAPCv6v+qqur/+v////8/wKv/qqoCqKqq" +
    "qqqqgqqCqqqqqqqqqqr+DMCq/v//qqr/+v////8//++vqgIAoKqqqqqqgqqCqqqqqqoKAKjq/8Oq////qqr/+v////8PALyqqgK4gqqqqqqqAigAqqqqqqoK" +
    "DICq+v/q////6qv++v////8PAKyqqgqsD6qqqqqqAAAAqqqqqqrAL7Cqqr/+/////7/6+v////8DMKyqqjrsAqiqqqqqAAAAqqqqqqrAP6Cqqrr////////q" +
    "+v////8DMKyqquoAAKCqqqqqqurqqqqqqiqAC6iqqvo////////q6v////8DMLyqqqoAgKqqqqqqqqqqqqqqqgoAAKqqquoP//////+r6v//P/ADAMCqqqr+" +
    "rqqqqqqqqqqqqqqqqqoKwKqqquoD//////+r6v//D/ADAMCqqqqqqqqqqqqqqqqqqqqqqqrquqqqqqrz//////+r6v//DwAAAMCqqqqqqqqqqqqqqqqqqqqq" +
    "qqqqqqqqquoDz/////+/qv//DwAAALCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqquoAwP////+/qv//DwAAALCqqqqqqqqq+v+vqqqqqqqqqqqqqqqqquowwP//" +
    "//+/qvr/PwAA/LCqqqqqqqqq/6v6q6qqqqqqqqqqqqqqqvowwP////+/qur//wMA/Lyqqqqqqqrqr6qqr6qqqqqqqqqqqqqqqj4wwP////+/qur//wMAP6yq" +
    "qqqqqqr6qqqq+q+qqqqqqqqqqqqqqg4AAP////+/qv8PAAAAAK+qqqqqqqq++q+q+vqrqqqqqqqqqqqqqg4AAA/8//+r/qr/AwAAwKuqqqqqqqqu/u+/+qq/" +
    "qqqqqqqqqqqqqg4AAAP8//+r/qqq//8A8Kqqqqqqqqqv//+/+qu+qqqqqqqqqqqqqg4AAAD8//+rr6r6q/r/v6qqKqiqqqqr////6qv6q6qqqqqqqqqqqg4P" +
    "AAD8//+qq+qvqqq+qqqqAKCqqqrr////6v+qr6qqqqqqqqqqqg4/AAD//7+qq+qqqqq6qqoCCACqqqrr////6v+qrqqqqqqqqgqoqj4/AAD//6+qqrqqqqr6" +
    "qioA+gKoqqrr////6v+rrqqqqqqqqgCAqjoAAPD//6uqqqqqqqrqqjrA7gOgqqru////+v+rvqqqqqqqCsAOqOoAAAD///+rqqqqqqrqq+oA7ACvqqr+////" +
    "+v+ruqqqqqqqAvwPoOoDAAAA8P+rqqqqqqrqr6oPAPCqqqqv//+//v+vuqqqqqqqD/A/gKr+PwD8/6q/q6qqqr6qrqo6AK+qqqqr//+v//+/uqqqqqqqOsAD" +
    "oKqq+vOvqqr6q6qqqq6qr6rq8Kqqqvqq/v+v//+/uqqqqqqqqgMAr6qq6r+qqqrq/6+qqq+qvv+rr6qqqvrq///q//+/uqqqqqqqqg7wqqqq+q+qqqrqqv+q" +
    "qquq/gO8qqqqqvr6/6/+//+/vqqqqqqqquqsqv6rvqqqqqqqqvr/6quqOgDwqqqqqvr+////////v6qqqqqqqqqq6gOvr6qqqqqqqqr/6quqOgDAqqqqqvr+" +
    "////////r6qqqqqqqqqq+gC8q6qqqqqqqqr+76uq+gDAqqqqqvr+//////8Pr6qqqqqqqqqq+gDwqq6qqqqq/6rq76uq6g/Aqqqqqvr+//////8Dr6qqqqqq" +
    "qqqqDgDwqv6qqqqq/6+q/quqqj7wqqqqqvr///////8Dr6qqqqqqqqqqDgCwqvqqqur//6+q/quqqjr8qqqqqur7/v////8AryoAqKqqqqqq/gC8qvqqqur/" +
    "//+v+quqqjq/qqqqqqr7/v/////ArwIAqKqqqqqq+gC8qvqr+v+q//+v+quqqvqrqqqqqqr++v//////rAIKoKqqqqqq6sOvqurr/6qq//+v+q+qqr6qqqqq" +
    "qqr++v///38NsAKqoKqqqqqqqvOvqur/qqr6//+/+q+qqr6qqqqqqqr66////1cPsIKqoKqqqqqqqr+uqur/qqr/////6q+qqq+qqqqqqqrq////f/UMsAKq" +
    "gKqqqqqqqq+vquqvqv//////6v+q6q+qqqqqqqr+/39V1T8AvAIogKqqqqqqqq+rquqv+v//////6v+q6q+qqqqqqqq+qv5V1T8AvAoAAKqqqqqqqq+rquqv" +
    "+v//////qv+r/quqqqqqquqrqur/v/8ArArA/6qqqqqqqq+qqvqr/v//////q////6qqqqqqqv6qqqqqqvoPv/q/qqqqqqqqqq+qqvqr/v//////q///v6qu" +
    "qqqqqr6qqqqqqqr+s6qqqqqqqqqqqq+qqvqr////////q/7/v6quqqqqqq+qqqqqqqr68Kqqqqqqqqqqqq+qqv6r////////r/7/v6qvqqqqqquqqqqqqqr6" +
    "wKqqqqqqqqq6qr6qqv6q////////r/7/v6qv6qqq6quqqqqqqqrqw6qqqqqqqqr6qv6qqv+q////////r/7/v6qv6qqq6uqqqqqqqqqqA6+qqqqqqqrqqvqr" +
    "+v/q////////v/r/v6qv6qqq6uqqqqqqqqqqD6+qqqqqqqvqqvqv+v/q////////v/r/v+qr6qqq6uqqqqqqqqqqPq+qqrqqqqvqq/r////q////////v/r/" +
    "v+qr6qqq6vr///+/qqqq/r+qqrqq6qvqq/r//6/+////////v/r/v+qr+qqq/v+rqqr+/6qqqr+qqrqqqqvqq/7//6/+/////////6r/v+qr+qrqv6qqqqqq" +
    "6r+qqr6qqrqq6qvqq/7//6/+/////////6v//+qr+qr6r6qqqqqq6v+qqr6qqrqqqquqq////6/+/////////6v///ur+qr+qqr///+rqvqrqr6qqrqqqq+q" +
    "/////6v//////////6v///+q+qqu6v//////v6qvqr6qqrqqqq+q/////6v///////////////+r+qqv+v//////v6qvqr6qqvqqqq/6/////6v/////////" +
    "//////+r/qqr/////////6uuqr6qqv6qqq/6/////6v//////////////////6qr/////////6/+qr+qqv6qqv///////////////////////////6ur////" +
    "/////6/+6q+qqv6q6v///////////////////////////+vr///////////++q+qqv+r+v/////////////////////////////r///////////6/6qqqv//" +
    "///////////////////////////////r///////////6///////////////////////////////////////r///////////6////////////////////////" +
    "///////////////r///////////7///////////////////////////////////////////////////7////////////////////////////////////////" +
    "///////////7////////////////////////////////////////////////////////////////////////////////////////////////////////////" +
    "////////////////////////////////////////////////////////////////////////";
  var bin = atob(B64), px = new Uint8Array(156 * 156);
  for (var i = 0; i < bin.length; i++) {
    var v = bin.charCodeAt(i);
    for (var k = 0; k < 4 && i * 4 + k < px.length; k++) px[i * 4 + k] = (v >> (k * 2)) & 3;
  }
  return { w: 156, h: 156, px: px };
})();

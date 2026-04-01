#!/usr/bin/env bun
var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node;
var __toESMCache_esm;
var __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= new WeakMap : __toESMCache_esm ??= new WeakMap;
    var cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  for (let key of __getOwnPropNames(mod))
    if (!__hasOwnProp.call(to, key))
      __defProp(to, key, {
        get: __accessProp.bind(mod, key),
        enumerable: true
      });
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);

// node_modules/qrcode-terminal/vendor/QRCode/QRMode.js
var require_QRMode = __commonJS((exports, module) => {
  module.exports = {
    MODE_NUMBER: 1 << 0,
    MODE_ALPHA_NUM: 1 << 1,
    MODE_8BIT_BYTE: 1 << 2,
    MODE_KANJI: 1 << 3
  };
});

// node_modules/qrcode-terminal/vendor/QRCode/QR8bitByte.js
var require_QR8bitByte = __commonJS((exports, module) => {
  var QRMode = require_QRMode();
  function QR8bitByte(data) {
    this.mode = QRMode.MODE_8BIT_BYTE;
    this.data = data;
  }
  QR8bitByte.prototype = {
    getLength: function() {
      return this.data.length;
    },
    write: function(buffer) {
      for (var i = 0;i < this.data.length; i++) {
        buffer.put(this.data.charCodeAt(i), 8);
      }
    }
  };
  module.exports = QR8bitByte;
});

// node_modules/qrcode-terminal/vendor/QRCode/QRMath.js
var require_QRMath = __commonJS((exports, module) => {
  var QRMath = {
    glog: function(n) {
      if (n < 1) {
        throw new Error("glog(" + n + ")");
      }
      return QRMath.LOG_TABLE[n];
    },
    gexp: function(n) {
      while (n < 0) {
        n += 255;
      }
      while (n >= 256) {
        n -= 255;
      }
      return QRMath.EXP_TABLE[n];
    },
    EXP_TABLE: new Array(256),
    LOG_TABLE: new Array(256)
  };
  for (i = 0;i < 8; i++) {
    QRMath.EXP_TABLE[i] = 1 << i;
  }
  var i;
  for (i = 8;i < 256; i++) {
    QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4] ^ QRMath.EXP_TABLE[i - 5] ^ QRMath.EXP_TABLE[i - 6] ^ QRMath.EXP_TABLE[i - 8];
  }
  var i;
  for (i = 0;i < 255; i++) {
    QRMath.LOG_TABLE[QRMath.EXP_TABLE[i]] = i;
  }
  var i;
  module.exports = QRMath;
});

// node_modules/qrcode-terminal/vendor/QRCode/QRPolynomial.js
var require_QRPolynomial = __commonJS((exports, module) => {
  var QRMath = require_QRMath();
  function QRPolynomial(num, shift) {
    if (num.length === undefined) {
      throw new Error(num.length + "/" + shift);
    }
    var offset = 0;
    while (offset < num.length && num[offset] === 0) {
      offset++;
    }
    this.num = new Array(num.length - offset + shift);
    for (var i = 0;i < num.length - offset; i++) {
      this.num[i] = num[i + offset];
    }
  }
  QRPolynomial.prototype = {
    get: function(index) {
      return this.num[index];
    },
    getLength: function() {
      return this.num.length;
    },
    multiply: function(e) {
      var num = new Array(this.getLength() + e.getLength() - 1);
      for (var i = 0;i < this.getLength(); i++) {
        for (var j = 0;j < e.getLength(); j++) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i)) + QRMath.glog(e.get(j)));
        }
      }
      return new QRPolynomial(num, 0);
    },
    mod: function(e) {
      if (this.getLength() - e.getLength() < 0) {
        return this;
      }
      var ratio = QRMath.glog(this.get(0)) - QRMath.glog(e.get(0));
      var num = new Array(this.getLength());
      for (var i = 0;i < this.getLength(); i++) {
        num[i] = this.get(i);
      }
      for (var x = 0;x < e.getLength(); x++) {
        num[x] ^= QRMath.gexp(QRMath.glog(e.get(x)) + ratio);
      }
      return new QRPolynomial(num, 0).mod(e);
    }
  };
  module.exports = QRPolynomial;
});

// node_modules/qrcode-terminal/vendor/QRCode/QRMaskPattern.js
var require_QRMaskPattern = __commonJS((exports, module) => {
  module.exports = {
    PATTERN000: 0,
    PATTERN001: 1,
    PATTERN010: 2,
    PATTERN011: 3,
    PATTERN100: 4,
    PATTERN101: 5,
    PATTERN110: 6,
    PATTERN111: 7
  };
});

// node_modules/qrcode-terminal/vendor/QRCode/QRUtil.js
var require_QRUtil = __commonJS((exports, module) => {
  var QRMode = require_QRMode();
  var QRPolynomial = require_QRPolynomial();
  var QRMath = require_QRMath();
  var QRMaskPattern = require_QRMaskPattern();
  var QRUtil = {
    PATTERN_POSITION_TABLE: [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ],
    G15: 1 << 10 | 1 << 8 | 1 << 5 | 1 << 4 | 1 << 2 | 1 << 1 | 1 << 0,
    G18: 1 << 12 | 1 << 11 | 1 << 10 | 1 << 9 | 1 << 8 | 1 << 5 | 1 << 2 | 1 << 0,
    G15_MASK: 1 << 14 | 1 << 12 | 1 << 10 | 1 << 4 | 1 << 1,
    getBCHTypeInfo: function(data) {
      var d = data << 10;
      while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) >= 0) {
        d ^= QRUtil.G15 << QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15);
      }
      return (data << 10 | d) ^ QRUtil.G15_MASK;
    },
    getBCHTypeNumber: function(data) {
      var d = data << 12;
      while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) >= 0) {
        d ^= QRUtil.G18 << QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18);
      }
      return data << 12 | d;
    },
    getBCHDigit: function(data) {
      var digit = 0;
      while (data !== 0) {
        digit++;
        data >>>= 1;
      }
      return digit;
    },
    getPatternPosition: function(typeNumber) {
      return QRUtil.PATTERN_POSITION_TABLE[typeNumber - 1];
    },
    getMask: function(maskPattern, i, j) {
      switch (maskPattern) {
        case QRMaskPattern.PATTERN000:
          return (i + j) % 2 === 0;
        case QRMaskPattern.PATTERN001:
          return i % 2 === 0;
        case QRMaskPattern.PATTERN010:
          return j % 3 === 0;
        case QRMaskPattern.PATTERN011:
          return (i + j) % 3 === 0;
        case QRMaskPattern.PATTERN100:
          return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
        case QRMaskPattern.PATTERN101:
          return i * j % 2 + i * j % 3 === 0;
        case QRMaskPattern.PATTERN110:
          return (i * j % 2 + i * j % 3) % 2 === 0;
        case QRMaskPattern.PATTERN111:
          return (i * j % 3 + (i + j) % 2) % 2 === 0;
        default:
          throw new Error("bad maskPattern:" + maskPattern);
      }
    },
    getErrorCorrectPolynomial: function(errorCorrectLength) {
      var a = new QRPolynomial([1], 0);
      for (var i = 0;i < errorCorrectLength; i++) {
        a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0));
      }
      return a;
    },
    getLengthInBits: function(mode, type) {
      if (1 <= type && type < 10) {
        switch (mode) {
          case QRMode.MODE_NUMBER:
            return 10;
          case QRMode.MODE_ALPHA_NUM:
            return 9;
          case QRMode.MODE_8BIT_BYTE:
            return 8;
          case QRMode.MODE_KANJI:
            return 8;
          default:
            throw new Error("mode:" + mode);
        }
      } else if (type < 27) {
        switch (mode) {
          case QRMode.MODE_NUMBER:
            return 12;
          case QRMode.MODE_ALPHA_NUM:
            return 11;
          case QRMode.MODE_8BIT_BYTE:
            return 16;
          case QRMode.MODE_KANJI:
            return 10;
          default:
            throw new Error("mode:" + mode);
        }
      } else if (type < 41) {
        switch (mode) {
          case QRMode.MODE_NUMBER:
            return 14;
          case QRMode.MODE_ALPHA_NUM:
            return 13;
          case QRMode.MODE_8BIT_BYTE:
            return 16;
          case QRMode.MODE_KANJI:
            return 12;
          default:
            throw new Error("mode:" + mode);
        }
      } else {
        throw new Error("type:" + type);
      }
    },
    getLostPoint: function(qrCode) {
      var moduleCount = qrCode.getModuleCount();
      var lostPoint = 0;
      var row = 0;
      var col = 0;
      for (row = 0;row < moduleCount; row++) {
        for (col = 0;col < moduleCount; col++) {
          var sameCount = 0;
          var dark = qrCode.isDark(row, col);
          for (var r = -1;r <= 1; r++) {
            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }
            for (var c = -1;c <= 1; c++) {
              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }
              if (r === 0 && c === 0) {
                continue;
              }
              if (dark === qrCode.isDark(row + r, col + c)) {
                sameCount++;
              }
            }
          }
          if (sameCount > 5) {
            lostPoint += 3 + sameCount - 5;
          }
        }
      }
      for (row = 0;row < moduleCount - 1; row++) {
        for (col = 0;col < moduleCount - 1; col++) {
          var count = 0;
          if (qrCode.isDark(row, col))
            count++;
          if (qrCode.isDark(row + 1, col))
            count++;
          if (qrCode.isDark(row, col + 1))
            count++;
          if (qrCode.isDark(row + 1, col + 1))
            count++;
          if (count === 0 || count === 4) {
            lostPoint += 3;
          }
        }
      }
      for (row = 0;row < moduleCount; row++) {
        for (col = 0;col < moduleCount - 6; col++) {
          if (qrCode.isDark(row, col) && !qrCode.isDark(row, col + 1) && qrCode.isDark(row, col + 2) && qrCode.isDark(row, col + 3) && qrCode.isDark(row, col + 4) && !qrCode.isDark(row, col + 5) && qrCode.isDark(row, col + 6)) {
            lostPoint += 40;
          }
        }
      }
      for (col = 0;col < moduleCount; col++) {
        for (row = 0;row < moduleCount - 6; row++) {
          if (qrCode.isDark(row, col) && !qrCode.isDark(row + 1, col) && qrCode.isDark(row + 2, col) && qrCode.isDark(row + 3, col) && qrCode.isDark(row + 4, col) && !qrCode.isDark(row + 5, col) && qrCode.isDark(row + 6, col)) {
            lostPoint += 40;
          }
        }
      }
      var darkCount = 0;
      for (col = 0;col < moduleCount; col++) {
        for (row = 0;row < moduleCount; row++) {
          if (qrCode.isDark(row, col)) {
            darkCount++;
          }
        }
      }
      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;
      return lostPoint;
    }
  };
  module.exports = QRUtil;
});

// node_modules/qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js
var require_QRErrorCorrectLevel = __commonJS((exports, module) => {
  module.exports = {
    L: 1,
    M: 0,
    Q: 3,
    H: 2
  };
});

// node_modules/qrcode-terminal/vendor/QRCode/QRRSBlock.js
var require_QRRSBlock = __commonJS((exports, module) => {
  var QRErrorCorrectLevel = require_QRErrorCorrectLevel();
  function QRRSBlock(totalCount, dataCount) {
    this.totalCount = totalCount;
    this.dataCount = dataCount;
  }
  QRRSBlock.RS_BLOCK_TABLE = [
    [1, 26, 19],
    [1, 26, 16],
    [1, 26, 13],
    [1, 26, 9],
    [1, 44, 34],
    [1, 44, 28],
    [1, 44, 22],
    [1, 44, 16],
    [1, 70, 55],
    [1, 70, 44],
    [2, 35, 17],
    [2, 35, 13],
    [1, 100, 80],
    [2, 50, 32],
    [2, 50, 24],
    [4, 25, 9],
    [1, 134, 108],
    [2, 67, 43],
    [2, 33, 15, 2, 34, 16],
    [2, 33, 11, 2, 34, 12],
    [2, 86, 68],
    [4, 43, 27],
    [4, 43, 19],
    [4, 43, 15],
    [2, 98, 78],
    [4, 49, 31],
    [2, 32, 14, 4, 33, 15],
    [4, 39, 13, 1, 40, 14],
    [2, 121, 97],
    [2, 60, 38, 2, 61, 39],
    [4, 40, 18, 2, 41, 19],
    [4, 40, 14, 2, 41, 15],
    [2, 146, 116],
    [3, 58, 36, 2, 59, 37],
    [4, 36, 16, 4, 37, 17],
    [4, 36, 12, 4, 37, 13],
    [2, 86, 68, 2, 87, 69],
    [4, 69, 43, 1, 70, 44],
    [6, 43, 19, 2, 44, 20],
    [6, 43, 15, 2, 44, 16],
    [4, 101, 81],
    [1, 80, 50, 4, 81, 51],
    [4, 50, 22, 4, 51, 23],
    [3, 36, 12, 8, 37, 13],
    [2, 116, 92, 2, 117, 93],
    [6, 58, 36, 2, 59, 37],
    [4, 46, 20, 6, 47, 21],
    [7, 42, 14, 4, 43, 15],
    [4, 133, 107],
    [8, 59, 37, 1, 60, 38],
    [8, 44, 20, 4, 45, 21],
    [12, 33, 11, 4, 34, 12],
    [3, 145, 115, 1, 146, 116],
    [4, 64, 40, 5, 65, 41],
    [11, 36, 16, 5, 37, 17],
    [11, 36, 12, 5, 37, 13],
    [5, 109, 87, 1, 110, 88],
    [5, 65, 41, 5, 66, 42],
    [5, 54, 24, 7, 55, 25],
    [11, 36, 12],
    [5, 122, 98, 1, 123, 99],
    [7, 73, 45, 3, 74, 46],
    [15, 43, 19, 2, 44, 20],
    [3, 45, 15, 13, 46, 16],
    [1, 135, 107, 5, 136, 108],
    [10, 74, 46, 1, 75, 47],
    [1, 50, 22, 15, 51, 23],
    [2, 42, 14, 17, 43, 15],
    [5, 150, 120, 1, 151, 121],
    [9, 69, 43, 4, 70, 44],
    [17, 50, 22, 1, 51, 23],
    [2, 42, 14, 19, 43, 15],
    [3, 141, 113, 4, 142, 114],
    [3, 70, 44, 11, 71, 45],
    [17, 47, 21, 4, 48, 22],
    [9, 39, 13, 16, 40, 14],
    [3, 135, 107, 5, 136, 108],
    [3, 67, 41, 13, 68, 42],
    [15, 54, 24, 5, 55, 25],
    [15, 43, 15, 10, 44, 16],
    [4, 144, 116, 4, 145, 117],
    [17, 68, 42],
    [17, 50, 22, 6, 51, 23],
    [19, 46, 16, 6, 47, 17],
    [2, 139, 111, 7, 140, 112],
    [17, 74, 46],
    [7, 54, 24, 16, 55, 25],
    [34, 37, 13],
    [4, 151, 121, 5, 152, 122],
    [4, 75, 47, 14, 76, 48],
    [11, 54, 24, 14, 55, 25],
    [16, 45, 15, 14, 46, 16],
    [6, 147, 117, 4, 148, 118],
    [6, 73, 45, 14, 74, 46],
    [11, 54, 24, 16, 55, 25],
    [30, 46, 16, 2, 47, 17],
    [8, 132, 106, 4, 133, 107],
    [8, 75, 47, 13, 76, 48],
    [7, 54, 24, 22, 55, 25],
    [22, 45, 15, 13, 46, 16],
    [10, 142, 114, 2, 143, 115],
    [19, 74, 46, 4, 75, 47],
    [28, 50, 22, 6, 51, 23],
    [33, 46, 16, 4, 47, 17],
    [8, 152, 122, 4, 153, 123],
    [22, 73, 45, 3, 74, 46],
    [8, 53, 23, 26, 54, 24],
    [12, 45, 15, 28, 46, 16],
    [3, 147, 117, 10, 148, 118],
    [3, 73, 45, 23, 74, 46],
    [4, 54, 24, 31, 55, 25],
    [11, 45, 15, 31, 46, 16],
    [7, 146, 116, 7, 147, 117],
    [21, 73, 45, 7, 74, 46],
    [1, 53, 23, 37, 54, 24],
    [19, 45, 15, 26, 46, 16],
    [5, 145, 115, 10, 146, 116],
    [19, 75, 47, 10, 76, 48],
    [15, 54, 24, 25, 55, 25],
    [23, 45, 15, 25, 46, 16],
    [13, 145, 115, 3, 146, 116],
    [2, 74, 46, 29, 75, 47],
    [42, 54, 24, 1, 55, 25],
    [23, 45, 15, 28, 46, 16],
    [17, 145, 115],
    [10, 74, 46, 23, 75, 47],
    [10, 54, 24, 35, 55, 25],
    [19, 45, 15, 35, 46, 16],
    [17, 145, 115, 1, 146, 116],
    [14, 74, 46, 21, 75, 47],
    [29, 54, 24, 19, 55, 25],
    [11, 45, 15, 46, 46, 16],
    [13, 145, 115, 6, 146, 116],
    [14, 74, 46, 23, 75, 47],
    [44, 54, 24, 7, 55, 25],
    [59, 46, 16, 1, 47, 17],
    [12, 151, 121, 7, 152, 122],
    [12, 75, 47, 26, 76, 48],
    [39, 54, 24, 14, 55, 25],
    [22, 45, 15, 41, 46, 16],
    [6, 151, 121, 14, 152, 122],
    [6, 75, 47, 34, 76, 48],
    [46, 54, 24, 10, 55, 25],
    [2, 45, 15, 64, 46, 16],
    [17, 152, 122, 4, 153, 123],
    [29, 74, 46, 14, 75, 47],
    [49, 54, 24, 10, 55, 25],
    [24, 45, 15, 46, 46, 16],
    [4, 152, 122, 18, 153, 123],
    [13, 74, 46, 32, 75, 47],
    [48, 54, 24, 14, 55, 25],
    [42, 45, 15, 32, 46, 16],
    [20, 147, 117, 4, 148, 118],
    [40, 75, 47, 7, 76, 48],
    [43, 54, 24, 22, 55, 25],
    [10, 45, 15, 67, 46, 16],
    [19, 148, 118, 6, 149, 119],
    [18, 75, 47, 31, 76, 48],
    [34, 54, 24, 34, 55, 25],
    [20, 45, 15, 61, 46, 16]
  ];
  QRRSBlock.getRSBlocks = function(typeNumber, errorCorrectLevel) {
    var rsBlock = QRRSBlock.getRsBlockTable(typeNumber, errorCorrectLevel);
    if (rsBlock === undefined) {
      throw new Error("bad rs block @ typeNumber:" + typeNumber + "/errorCorrectLevel:" + errorCorrectLevel);
    }
    var length = rsBlock.length / 3;
    var list = [];
    for (var i = 0;i < length; i++) {
      var count = rsBlock[i * 3 + 0];
      var totalCount = rsBlock[i * 3 + 1];
      var dataCount = rsBlock[i * 3 + 2];
      for (var j = 0;j < count; j++) {
        list.push(new QRRSBlock(totalCount, dataCount));
      }
    }
    return list;
  };
  QRRSBlock.getRsBlockTable = function(typeNumber, errorCorrectLevel) {
    switch (errorCorrectLevel) {
      case QRErrorCorrectLevel.L:
        return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectLevel.M:
        return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectLevel.Q:
        return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectLevel.H:
        return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default:
        return;
    }
  };
  module.exports = QRRSBlock;
});

// node_modules/qrcode-terminal/vendor/QRCode/QRBitBuffer.js
var require_QRBitBuffer = __commonJS((exports, module) => {
  function QRBitBuffer() {
    this.buffer = [];
    this.length = 0;
  }
  QRBitBuffer.prototype = {
    get: function(index) {
      var bufIndex = Math.floor(index / 8);
      return (this.buffer[bufIndex] >>> 7 - index % 8 & 1) == 1;
    },
    put: function(num, length) {
      for (var i = 0;i < length; i++) {
        this.putBit((num >>> length - i - 1 & 1) == 1);
      }
    },
    getLengthInBits: function() {
      return this.length;
    },
    putBit: function(bit) {
      var bufIndex = Math.floor(this.length / 8);
      if (this.buffer.length <= bufIndex) {
        this.buffer.push(0);
      }
      if (bit) {
        this.buffer[bufIndex] |= 128 >>> this.length % 8;
      }
      this.length++;
    }
  };
  module.exports = QRBitBuffer;
});

// node_modules/qrcode-terminal/vendor/QRCode/index.js
var require_QRCode = __commonJS((exports, module) => {
  var QR8bitByte = require_QR8bitByte();
  var QRUtil = require_QRUtil();
  var QRPolynomial = require_QRPolynomial();
  var QRRSBlock = require_QRRSBlock();
  var QRBitBuffer = require_QRBitBuffer();
  function QRCode(typeNumber, errorCorrectLevel) {
    this.typeNumber = typeNumber;
    this.errorCorrectLevel = errorCorrectLevel;
    this.modules = null;
    this.moduleCount = 0;
    this.dataCache = null;
    this.dataList = [];
  }
  QRCode.prototype = {
    addData: function(data) {
      var newData = new QR8bitByte(data);
      this.dataList.push(newData);
      this.dataCache = null;
    },
    isDark: function(row, col) {
      if (row < 0 || this.moduleCount <= row || col < 0 || this.moduleCount <= col) {
        throw new Error(row + "," + col);
      }
      return this.modules[row][col];
    },
    getModuleCount: function() {
      return this.moduleCount;
    },
    make: function() {
      if (this.typeNumber < 1) {
        var typeNumber = 1;
        for (typeNumber = 1;typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, this.errorCorrectLevel);
          var buffer = new QRBitBuffer;
          var totalDataCount = 0;
          for (var i = 0;i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }
          for (var x = 0;x < this.dataList.length; x++) {
            var data = this.dataList[x];
            buffer.put(data.mode, 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber));
            data.write(buffer);
          }
          if (buffer.getLengthInBits() <= totalDataCount * 8)
            break;
        }
        this.typeNumber = typeNumber;
      }
      this.makeImpl(false, this.getBestMaskPattern());
    },
    makeImpl: function(test, maskPattern) {
      this.moduleCount = this.typeNumber * 4 + 17;
      this.modules = new Array(this.moduleCount);
      for (var row = 0;row < this.moduleCount; row++) {
        this.modules[row] = new Array(this.moduleCount);
        for (var col = 0;col < this.moduleCount; col++) {
          this.modules[row][col] = null;
        }
      }
      this.setupPositionProbePattern(0, 0);
      this.setupPositionProbePattern(this.moduleCount - 7, 0);
      this.setupPositionProbePattern(0, this.moduleCount - 7);
      this.setupPositionAdjustPattern();
      this.setupTimingPattern();
      this.setupTypeInfo(test, maskPattern);
      if (this.typeNumber >= 7) {
        this.setupTypeNumber(test);
      }
      if (this.dataCache === null) {
        this.dataCache = QRCode.createData(this.typeNumber, this.errorCorrectLevel, this.dataList);
      }
      this.mapData(this.dataCache, maskPattern);
    },
    setupPositionProbePattern: function(row, col) {
      for (var r = -1;r <= 7; r++) {
        if (row + r <= -1 || this.moduleCount <= row + r)
          continue;
        for (var c = -1;c <= 7; c++) {
          if (col + c <= -1 || this.moduleCount <= col + c)
            continue;
          if (0 <= r && r <= 6 && (c === 0 || c === 6) || 0 <= c && c <= 6 && (r === 0 || r === 6) || 2 <= r && r <= 4 && 2 <= c && c <= 4) {
            this.modules[row + r][col + c] = true;
          } else {
            this.modules[row + r][col + c] = false;
          }
        }
      }
    },
    getBestMaskPattern: function() {
      var minLostPoint = 0;
      var pattern = 0;
      for (var i = 0;i < 8; i++) {
        this.makeImpl(true, i);
        var lostPoint = QRUtil.getLostPoint(this);
        if (i === 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }
      return pattern;
    },
    createMovieClip: function(target_mc, instance_name, depth) {
      var qr_mc = target_mc.createEmptyMovieClip(instance_name, depth);
      var cs = 1;
      this.make();
      for (var row = 0;row < this.modules.length; row++) {
        var y = row * cs;
        for (var col = 0;col < this.modules[row].length; col++) {
          var x = col * cs;
          var dark = this.modules[row][col];
          if (dark) {
            qr_mc.beginFill(0, 100);
            qr_mc.moveTo(x, y);
            qr_mc.lineTo(x + cs, y);
            qr_mc.lineTo(x + cs, y + cs);
            qr_mc.lineTo(x, y + cs);
            qr_mc.endFill();
          }
        }
      }
      return qr_mc;
    },
    setupTimingPattern: function() {
      for (var r = 8;r < this.moduleCount - 8; r++) {
        if (this.modules[r][6] !== null) {
          continue;
        }
        this.modules[r][6] = r % 2 === 0;
      }
      for (var c = 8;c < this.moduleCount - 8; c++) {
        if (this.modules[6][c] !== null) {
          continue;
        }
        this.modules[6][c] = c % 2 === 0;
      }
    },
    setupPositionAdjustPattern: function() {
      var pos = QRUtil.getPatternPosition(this.typeNumber);
      for (var i = 0;i < pos.length; i++) {
        for (var j = 0;j < pos.length; j++) {
          var row = pos[i];
          var col = pos[j];
          if (this.modules[row][col] !== null) {
            continue;
          }
          for (var r = -2;r <= 2; r++) {
            for (var c = -2;c <= 2; c++) {
              if (Math.abs(r) === 2 || Math.abs(c) === 2 || r === 0 && c === 0) {
                this.modules[row + r][col + c] = true;
              } else {
                this.modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    },
    setupTypeNumber: function(test) {
      var bits = QRUtil.getBCHTypeNumber(this.typeNumber);
      var mod;
      for (var i = 0;i < 18; i++) {
        mod = !test && (bits >> i & 1) === 1;
        this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = mod;
      }
      for (var x = 0;x < 18; x++) {
        mod = !test && (bits >> x & 1) === 1;
        this.modules[x % 3 + this.moduleCount - 8 - 3][Math.floor(x / 3)] = mod;
      }
    },
    setupTypeInfo: function(test, maskPattern) {
      var data = this.errorCorrectLevel << 3 | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);
      var mod;
      for (var v = 0;v < 15; v++) {
        mod = !test && (bits >> v & 1) === 1;
        if (v < 6) {
          this.modules[v][8] = mod;
        } else if (v < 8) {
          this.modules[v + 1][8] = mod;
        } else {
          this.modules[this.moduleCount - 15 + v][8] = mod;
        }
      }
      for (var h = 0;h < 15; h++) {
        mod = !test && (bits >> h & 1) === 1;
        if (h < 8) {
          this.modules[8][this.moduleCount - h - 1] = mod;
        } else if (h < 9) {
          this.modules[8][15 - h - 1 + 1] = mod;
        } else {
          this.modules[8][15 - h - 1] = mod;
        }
      }
      this.modules[this.moduleCount - 8][8] = !test;
    },
    mapData: function(data, maskPattern) {
      var inc = -1;
      var row = this.moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      for (var col = this.moduleCount - 1;col > 0; col -= 2) {
        if (col === 6)
          col--;
        while (true) {
          for (var c = 0;c < 2; c++) {
            if (this.modules[row][col - c] === null) {
              var dark = false;
              if (byteIndex < data.length) {
                dark = (data[byteIndex] >>> bitIndex & 1) === 1;
              }
              var mask = QRUtil.getMask(maskPattern, row, col - c);
              if (mask) {
                dark = !dark;
              }
              this.modules[row][col - c] = dark;
              bitIndex--;
              if (bitIndex === -1) {
                byteIndex++;
                bitIndex = 7;
              }
            }
          }
          row += inc;
          if (row < 0 || this.moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    }
  };
  QRCode.PAD0 = 236;
  QRCode.PAD1 = 17;
  QRCode.createData = function(typeNumber, errorCorrectLevel, dataList) {
    var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectLevel);
    var buffer = new QRBitBuffer;
    for (var i = 0;i < dataList.length; i++) {
      var data = dataList[i];
      buffer.put(data.mode, 4);
      buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber));
      data.write(buffer);
    }
    var totalDataCount = 0;
    for (var x = 0;x < rsBlocks.length; x++) {
      totalDataCount += rsBlocks[x].dataCount;
    }
    if (buffer.getLengthInBits() > totalDataCount * 8) {
      throw new Error("code length overflow. (" + buffer.getLengthInBits() + ">" + totalDataCount * 8 + ")");
    }
    if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
      buffer.put(0, 4);
    }
    while (buffer.getLengthInBits() % 8 !== 0) {
      buffer.putBit(false);
    }
    while (true) {
      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(QRCode.PAD0, 8);
      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(QRCode.PAD1, 8);
    }
    return QRCode.createBytes(buffer, rsBlocks);
  };
  QRCode.createBytes = function(buffer, rsBlocks) {
    var offset = 0;
    var maxDcCount = 0;
    var maxEcCount = 0;
    var dcdata = new Array(rsBlocks.length);
    var ecdata = new Array(rsBlocks.length);
    for (var r = 0;r < rsBlocks.length; r++) {
      var dcCount = rsBlocks[r].dataCount;
      var ecCount = rsBlocks[r].totalCount - dcCount;
      maxDcCount = Math.max(maxDcCount, dcCount);
      maxEcCount = Math.max(maxEcCount, ecCount);
      dcdata[r] = new Array(dcCount);
      for (var i = 0;i < dcdata[r].length; i++) {
        dcdata[r][i] = 255 & buffer.buffer[i + offset];
      }
      offset += dcCount;
      var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
      var rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);
      var modPoly = rawPoly.mod(rsPoly);
      ecdata[r] = new Array(rsPoly.getLength() - 1);
      for (var x = 0;x < ecdata[r].length; x++) {
        var modIndex = x + modPoly.getLength() - ecdata[r].length;
        ecdata[r][x] = modIndex >= 0 ? modPoly.get(modIndex) : 0;
      }
    }
    var totalCodeCount = 0;
    for (var y = 0;y < rsBlocks.length; y++) {
      totalCodeCount += rsBlocks[y].totalCount;
    }
    var data = new Array(totalCodeCount);
    var index = 0;
    for (var z = 0;z < maxDcCount; z++) {
      for (var s = 0;s < rsBlocks.length; s++) {
        if (z < dcdata[s].length) {
          data[index++] = dcdata[s][z];
        }
      }
    }
    for (var xx = 0;xx < maxEcCount; xx++) {
      for (var t = 0;t < rsBlocks.length; t++) {
        if (xx < ecdata[t].length) {
          data[index++] = ecdata[t][xx];
        }
      }
    }
    return data;
  };
  module.exports = QRCode;
});

// node_modules/qrcode-terminal/lib/main.js
var require_main = __commonJS((exports, module) => {
  var QRCode = require_QRCode();
  var QRErrorCorrectLevel = require_QRErrorCorrectLevel();
  var black = "\x1B[40m  \x1B[0m";
  var white = "\x1B[47m  \x1B[0m";
  var toCell = function(isBlack) {
    return isBlack ? black : white;
  };
  var repeat = function(color) {
    return {
      times: function(count) {
        return new Array(count).join(color);
      }
    };
  };
  var fill = function(length, value) {
    var arr = new Array(length);
    for (var i = 0;i < length; i++) {
      arr[i] = value;
    }
    return arr;
  };
  module.exports = {
    error: QRErrorCorrectLevel.L,
    generate: function(input, opts, cb) {
      if (typeof opts === "function") {
        cb = opts;
        opts = {};
      }
      var qrcode = new QRCode(-1, this.error);
      qrcode.addData(input);
      qrcode.make();
      var output = "";
      if (opts && opts.small) {
        var BLACK = true, WHITE = false;
        var moduleCount = qrcode.getModuleCount();
        var moduleData = qrcode.modules.slice();
        var oddRow = moduleCount % 2 === 1;
        if (oddRow) {
          moduleData.push(fill(moduleCount, WHITE));
        }
        var platte = {
          WHITE_ALL: "█",
          WHITE_BLACK: "▀",
          BLACK_WHITE: "▄",
          BLACK_ALL: " "
        };
        var borderTop = repeat(platte.BLACK_WHITE).times(moduleCount + 3);
        var borderBottom = repeat(platte.WHITE_BLACK).times(moduleCount + 3);
        output += borderTop + `
`;
        for (var row = 0;row < moduleCount; row += 2) {
          output += platte.WHITE_ALL;
          for (var col = 0;col < moduleCount; col++) {
            if (moduleData[row][col] === WHITE && moduleData[row + 1][col] === WHITE) {
              output += platte.WHITE_ALL;
            } else if (moduleData[row][col] === WHITE && moduleData[row + 1][col] === BLACK) {
              output += platte.WHITE_BLACK;
            } else if (moduleData[row][col] === BLACK && moduleData[row + 1][col] === WHITE) {
              output += platte.BLACK_WHITE;
            } else {
              output += platte.BLACK_ALL;
            }
          }
          output += platte.WHITE_ALL + `
`;
        }
        if (!oddRow) {
          output += borderBottom;
        }
      } else {
        var border = repeat(white).times(qrcode.getModuleCount() + 3);
        output += border + `
`;
        qrcode.modules.forEach(function(row2) {
          output += white;
          output += row2.map(toCell).join("");
          output += white + `
`;
        });
        output += border;
      }
      if (cb)
        cb(output);
      else
        console.log(output);
    },
    setErrorLevel: function(error) {
      this.error = QRErrorCorrectLevel[error] || this.error;
    }
  };
});

// codex-bridge.ts
import crypto2 from "crypto";
import fs4 from "fs";
import { spawn, spawnSync } from "child_process";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import os from "os";
import path4 from "path";

// wechat-common.ts
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
var CHANNEL_VERSION = "0.2.0";
var DEFAULT_BASE_URL = "https://ilinkai.weixin.qq.com";
var CDN_BASE_URL = "https://novac2c.cdn.weixin.qq.com/c2c";
var BOT_TYPE = "3";
var CREDENTIALS_DIR = path.join(process.env.HOME || "~", ".claude", "channels", "wechat");
var CREDENTIALS_FILE = path.join(CREDENTIALS_DIR, "account.json");
var CONTEXT_TOKEN_FILE = path.join(CREDENTIALS_DIR, "context_tokens.json");
var BRIDGE_STATE_DIR = path.join(process.env.HOME || "~", ".codex-wechat-bridge");
var LONG_POLL_TIMEOUT_MS = 35000;
var MSG_TYPE_USER = 1;
var MSG_TYPE_BOT = 2;
var MSG_STATE_FINISH = 2;
var MSG_ITEM_TEXT = 1;
var MSG_ITEM_IMAGE = 2;
var MSG_ITEM_VOICE = 3;
var MSG_ITEM_FILE = 4;
var MSG_ITEM_VIDEO = 5;
function normalizeWechatId(value) {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}
function decryptAesEcb(data, keyBase64) {
  const base64Decoded = Buffer.from(keyBase64, "base64");
  const decodedText = base64Decoded.toString("utf-8").trim();
  const key = /^[0-9a-fA-F]{32}$/.test(decodedText) ? Buffer.from(decodedText, "hex") : base64Decoded;
  const decipher = crypto.createDecipheriv("aes-128-ecb", key, null);
  decipher.setAutoPadding(true);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}
function resolveWechatCdnUrl(params) {
  if (params.cdnUrl) {
    if (/^https?:\/\//.test(params.cdnUrl)) {
      return params.cdnUrl;
    }
    return new URL(params.cdnUrl.replace(/^\//, ""), `${CDN_BASE_URL}/`).toString();
  }
  if (params.encryptQueryParam) {
    return `${CDN_BASE_URL}?${params.encryptQueryParam.replace(/^\?/, "")}`;
  }
  throw new Error("missing CDN reference");
}
async function downloadAndDecryptMedia(mediaRef, aesKeyBase64) {
  const res = await fetch(resolveWechatCdnUrl(mediaRef), {
    signal: AbortSignal.timeout(30000)
  });
  if (!res.ok)
    throw new Error(`CDN download failed: ${res.status}`);
  const encrypted = Buffer.from(await res.arrayBuffer());
  return decryptAesEcb(encrypted, aesKeyBase64);
}
function getFirstFileItem(msg) {
  for (const item of msg.item_list ?? []) {
    if (item.type === MSG_ITEM_FILE) {
      return item.file_item;
    }
  }
  return;
}
function loadJsonFile(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return fallback;
  }
}
function ensureCredentialsDir() {
  fs.mkdirSync(CREDENTIALS_DIR, { recursive: true });
}
function ensureBridgeStateDir() {
  fs.mkdirSync(BRIDGE_STATE_DIR, { recursive: true });
}
function loadCredentials() {
  try {
    if (!fs.existsSync(CREDENTIALS_FILE))
      return null;
    return JSON.parse(fs.readFileSync(CREDENTIALS_FILE, "utf-8"));
  } catch {
    return null;
  }
}
function saveCredentials(data) {
  ensureCredentialsDir();
  fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(data, null, 2), "utf-8");
  try {
    fs.chmodSync(CREDENTIALS_FILE, 384);
  } catch {}
}
function randomWechatUin() {
  const uint32 = crypto.randomBytes(4).readUInt32BE(0);
  return Buffer.from(String(uint32), "utf-8").toString("base64");
}
function buildHeaders(token, body) {
  const headers = {
    "Content-Type": "application/json",
    AuthorizationType: "ilink_bot_token",
    "X-WECHAT-UIN": randomWechatUin()
  };
  if (body) {
    headers["Content-Length"] = String(Buffer.byteLength(body, "utf-8"));
  }
  if (token?.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}
async function apiFetch(params) {
  const base = params.baseUrl.endsWith("/") ? params.baseUrl : `${params.baseUrl}/`;
  const url = new URL(params.endpoint, base).toString();
  const headers = buildHeaders(params.token, params.body);
  const controller = new AbortController;
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: params.body,
      signal: controller.signal
    });
    clearTimeout(timer);
    const text = await res.text();
    if (!res.ok)
      throw new Error(`HTTP ${res.status}: ${text}`);
    return text;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}
async function fetchQRCode(baseUrl) {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const url = new URL(`ilink/bot/get_bot_qrcode?bot_type=${encodeURIComponent(BOT_TYPE)}`, base);
  const res = await fetch(url.toString());
  if (!res.ok)
    throw new Error(`QR fetch failed: ${res.status}`);
  return await res.json();
}
async function pollQRStatus(baseUrl, qrcode) {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const url = new URL(`ilink/bot/get_qrcode_status?qrcode=${encodeURIComponent(qrcode)}`, base);
  const controller = new AbortController;
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const res = await fetch(url.toString(), {
      headers: { "iLink-App-ClientVersion": "1" },
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok)
      throw new Error(`QR status failed: ${res.status}`);
    return await res.json();
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === "AbortError") {
      return { status: "wait" };
    }
    throw err;
  }
}
function extractContent(msg) {
  if (!msg.item_list?.length)
    return null;
  for (const item of msg.item_list) {
    switch (item.type) {
      case MSG_ITEM_TEXT: {
        if (!item.text_item?.text)
          continue;
        let text = item.text_item.text;
        if (item.ref_msg?.title) {
          text = `[引用: ${item.ref_msg.title}]
${text}`;
        }
        return { text, msgType: "text" };
      }
      case MSG_ITEM_VOICE: {
        const transcript = item.voice_item?.text;
        return {
          text: transcript ? `[语音转文字] ${transcript}` : "[语音消息（无文字转录）]",
          msgType: "voice"
        };
      }
      case MSG_ITEM_IMAGE: {
        const img = item.image_item;
        const dims = img?.width && img?.height ? ` (${img.width}×${img.height})` : "";
        return {
          text: `[图片${dims}]`,
          msgType: "image"
        };
      }
      case MSG_ITEM_FILE: {
        const file = item.file_item;
        const name = file?.file_name ? ` "${file.file_name}"` : "";
        const size = file?.file_size ? ` (${(file.file_size / 1024).toFixed(1)} KB)` : "";
        return {
          text: `[文件${name}${size}]`,
          msgType: "file"
        };
      }
      case MSG_ITEM_VIDEO: {
        const video = item.video_item;
        const duration = video?.duration_ms ? ` (${(video.duration_ms / 1000).toFixed(1)}s)` : "";
        return {
          text: `[视频${duration}]`,
          msgType: "video"
        };
      }
      default:
        return { text: `[未知消息类型 ${item.type}]`, msgType: "unknown" };
    }
  }
  return null;
}

// file-logger.ts
import fs3 from "node:fs";
import path3 from "node:path";

// wechat-common.ts
import fs2 from "node:fs";
import path2 from "node:path";
var CREDENTIALS_DIR2 = path2.join(process.env.HOME || "~", ".claude", "channels", "wechat");
var CREDENTIALS_FILE2 = path2.join(CREDENTIALS_DIR2, "account.json");
var CONTEXT_TOKEN_FILE2 = path2.join(CREDENTIALS_DIR2, "context_tokens.json");
var BRIDGE_STATE_DIR2 = path2.join(process.env.HOME || "~", ".codex-wechat-bridge");
function ensureBridgeStateDir2() {
  fs2.mkdirSync(BRIDGE_STATE_DIR2, { recursive: true });
}

// file-logger.ts
var LOGS_DIR = path3.join(BRIDGE_STATE_DIR2, "logs");
function appendLogLine(logName, level, message, details) {
  try {
    ensureBridgeStateDir2();
    fs3.mkdirSync(LOGS_DIR, { recursive: true });
    const logFile = path3.join(LOGS_DIR, `${logName}.log`);
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      message,
      ...details ? { details } : {}
    });
    fs3.appendFileSync(logFile, line + `
`, "utf-8");
  } catch {}
}

// codex-bridge.ts
var SYNC_BUF_FILE = path4.join(CREDENTIALS_DIR, "sync_buf.txt");
var HISTORY_FILE = path4.join(BRIDGE_STATE_DIR, "codex_history.json");
var SESSION_PREFS_FILE = path4.join(BRIDGE_STATE_DIR, "codex_session_prefs.json");
var CODEX_CONFIG_FILE = path4.join(process.env.HOME || "~", ".codex", "config.toml");
var CODEX_MODELS_CACHE_FILE = path4.join(process.env.HOME || "~", ".codex", "models_cache.json");
var MAX_CONSECUTIVE_FAILURES = 3;
var BACKOFF_DELAY_MS = 30000;
var RETRY_DELAY_MS = 2000;
var MAX_ATTACHMENT_DOWNLOAD_BYTES = 32 * 1024 * 1024;
var MAX_ATTACHMENT_EXTRACT_BYTES = 8 * 1024 * 1024;
var MAX_ATTACHMENT_PROMPT_CHARS = 20000;
var TEXT_ATTACHMENT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".xml",
  ".html",
  ".htm",
  ".yaml",
  ".yml"
]);
function previewSensitiveValue(value) {
  if (typeof value !== "string")
    return value;
  if (value.length <= 16)
    return value;
  return `${value.slice(0, 8)}...${value.slice(-8)} (len=${value.length})`;
}
function sanitizeFileItemForLog(fileItem) {
  if (!fileItem)
    return null;
  const raw = fileItem;
  const sanitized = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === "media" && value && typeof value === "object") {
      sanitized[key] = sanitizeFileItemForLog(value);
    } else if (key === "aes_key" || key === "encrypt_query_param" || key === "full_url") {
      sanitized[key] = previewSensitiveValue(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}
function getFileMediaDownloadInfo(fileItem) {
  return {
    aesKey: fileItem.aes_key || fileItem.media?.aes_key,
    cdnUrl: fileItem.cdn_url || fileItem.media?.cdn_url,
    encryptQueryParam: fileItem.encrypt_query_param || fileItem.media?.encrypt_query_param,
    fullUrl: fileItem.media?.full_url,
    mediaId: fileItem.media_id || fileItem.media?.media_id
  };
}
function log(msg) {
  appendLogLine("codex-bridge", "info", msg);
  process.stderr.write(`[codex-bridge] ${msg}
`);
}
function logError(msg) {
  appendLogLine("codex-bridge", "error", msg);
  process.stderr.write(`[codex-bridge] ERROR: ${msg}
`);
}
async function doQRLogin(baseUrl) {
  log("\u672A\u627E\u5230\u5FAE\u4FE1\u51ED\u636E\uFF0C\u5F00\u59CB\u4E8C\u7EF4\u7801\u767B\u5F55...");
  const qrResp = await fetchQRCode(baseUrl);
  log(`
\u626B\u7801\u94FE\u63A5\uFF08\u53EF\u590D\u5236\u5230\u6D4F\u89C8\u5668\u6216\u7528"\u4ECE\u76F8\u518C\u9009\u53D6"\u626B\u63CF\uFF09:
${qrResp.qrcode_img_content}
`);
  try {
    const qrterm = await Promise.resolve().then(() => __toESM(require_main(), 1));
    await new Promise((resolve) => {
      qrterm.default.generate(qrResp.qrcode_img_content, { small: true }, (qr) => {
        process.stderr.write(qr + `
`);
        resolve();
      });
    });
  } catch {}
  log("\u7B49\u5F85\u5FAE\u4FE1\u626B\u7801\u786E\u8BA4...");
  const deadline = Date.now() + 480000;
  let scannedPrinted = false;
  while (Date.now() < deadline) {
    const status = await pollQRStatus(baseUrl, qrResp.qrcode);
    switch (status.status) {
      case "wait":
        break;
      case "scaned":
        if (!scannedPrinted) {
          log("\u5DF2\u626B\u7801\uFF0C\u8BF7\u5728\u5FAE\u4FE1\u5185\u786E\u8BA4\u3002");
          scannedPrinted = true;
        }
        break;
      case "expired":
        logError("\u4E8C\u7EF4\u7801\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u542F\u52A8\u3002");
        return null;
      case "confirmed": {
        if (!status.ilink_bot_id || !status.bot_token) {
          logError("\u767B\u5F55\u786E\u8BA4\u540E\u7F3A\u5C11 bot \u4FE1\u606F\u3002");
          return null;
        }
        const account = {
          token: status.bot_token,
          baseUrl: status.baseurl || baseUrl,
          accountId: status.ilink_bot_id,
          userId: status.ilink_user_id,
          savedAt: new Date().toISOString()
        };
        saveCredentials(account);
        log(`\u5FAE\u4FE1\u767B\u5F55\u6210\u529F\uFF0C\u8D26\u53F7: ${account.accountId}`);
        return account;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  logError("\u4E8C\u7EF4\u7801\u767B\u5F55\u8D85\u65F6\u3002");
  return null;
}
var contextTokenCache = new Map(Object.entries(loadJsonFile(CONTEXT_TOKEN_FILE, {})).filter(([key]) => Boolean(normalizeWechatId(key))));
function cacheContextToken(key, token) {
  const normalizedKey = normalizeWechatId(key);
  if (!normalizedKey)
    return;
  contextTokenCache.set(normalizedKey, token);
  ensureCredentialsDir();
  fs4.writeFileSync(CONTEXT_TOKEN_FILE, JSON.stringify(Object.fromEntries(contextTokenCache), null, 2), "utf-8");
}
function getCachedContextToken(key) {
  const normalizedKey = normalizeWechatId(key);
  return normalizedKey ? contextTokenCache.get(normalizedKey) : undefined;
}
var historyStore = loadJsonFile(HISTORY_FILE, {});
var sessionPrefsStore = loadJsonFile(SESSION_PREFS_FILE, {});
function persistHistory() {
  ensureBridgeStateDir();
  fs4.writeFileSync(HISTORY_FILE, JSON.stringify(historyStore, null, 2), "utf-8");
}
function persistSessionPrefs() {
  ensureBridgeStateDir();
  fs4.writeFileSync(SESSION_PREFS_FILE, JSON.stringify(sessionPrefsStore, null, 2), "utf-8");
}
function getMaxHistoryMessages() {
  const raw = Number(process.env.CODEX_BRIDGE_MAX_HISTORY || "12");
  if (!Number.isFinite(raw) || raw < 2)
    return 12;
  return Math.min(Math.floor(raw), 40);
}
function getChatHistory(chatKey) {
  historyStore[chatKey] = historyStore[chatKey] || { messages: [] };
  return historyStore[chatKey];
}
function appendHistory(chatKey, role, text) {
  const history = getChatHistory(chatKey);
  history.messages.push({
    role,
    text,
    at: new Date().toISOString()
  });
  history.messages = history.messages.slice(-getMaxHistoryMessages());
  persistHistory();
}
function formatHistory(chatKey) {
  const history = getChatHistory(chatKey).messages;
  if (!history.length)
    return "(empty)";
  return history.map((entry) => `${entry.role === "user" ? "\u7528\u6237" : "\u52A9\u624B"}: ${entry.text}`).join(`

`);
}
function getChatSessionPrefs(chatKey) {
  sessionPrefsStore[chatKey] = sessionPrefsStore[chatKey] || {};
  return sessionPrefsStore[chatKey];
}
function getChatModel(chatKey) {
  return getChatSessionPrefs(chatKey).model;
}
function setChatModel(chatKey, model) {
  const prefs = getChatSessionPrefs(chatKey);
  if (model) {
    prefs.model = model;
  } else {
    delete prefs.model;
  }
  persistSessionPrefs();
}
function parseSessionCommand(text) {
  const trimmed = text.trim();
  if (trimmed === "/help") {
    return { kind: "help" };
  }
  if (trimmed === "/history") {
    return { kind: "history" };
  }
  if (trimmed === "/reset") {
    return { kind: "reset-chat" };
  }
  if (!trimmed.startsWith("/model"))
    return null;
  const rest = trimmed.slice("/model".length).trim();
  if (!rest) {
    return { kind: "show-model" };
  }
  if (["default", "reset", "clear"].includes(rest.toLowerCase())) {
    return { kind: "reset-model" };
  }
  return { kind: "set-model", model: rest };
}
function getDefaultCodexModel() {
  try {
    const raw = fs4.readFileSync(CODEX_CONFIG_FILE, "utf-8");
    const match = raw.match(/^\s*model\s*=\s*"([^"]+)"/m);
    return match?.[1]?.trim();
  } catch {
    return;
  }
}
function getAvailableModels() {
  try {
    const raw = JSON.parse(fs4.readFileSync(CODEX_MODELS_CACHE_FILE, "utf-8"));
    return (raw.models || []).filter((model) => model.slug && model.visibility !== "hidden").map((model) => ({
      slug: model.slug,
      displayName: model.display_name || model.slug,
      description: model.description,
      priority: model.priority
    })).sort((a, b) => (a.priority ?? 9999) - (b.priority ?? 9999) || a.slug.localeCompare(b.slug));
  } catch {
    return [];
  }
}
function resolveModelSelection(input) {
  const trimmed = input.trim();
  if (!trimmed)
    return;
  const availableModels = getAvailableModels();
  if (/^\d+$/.test(trimmed)) {
    const index = Number(trimmed) - 1;
    return availableModels[index]?.slug;
  }
  const exact = availableModels.find((model) => model.slug === trimmed || model.displayName === trimmed);
  return exact?.slug || trimmed;
}
function clearChatHistory(chatKey) {
  historyStore[chatKey] = { messages: [] };
  persistHistory();
}
function renderRecentHistory(chatKey) {
  const history = getChatHistory(chatKey).messages;
  if (!history.length) {
    return "\u5F53\u524D\u4F1A\u8BDD\u8FD8\u6CA1\u6709\u5386\u53F2\u8BB0\u5F55\u3002";
  }
  const lines = history.slice(-8).map((entry, index) => {
    const role = entry.role === "user" ? "\u7528\u6237" : "\u52A9\u624B";
    return `${index + 1}. ${role}: ${entry.text}`;
  });
  return ["\u6700\u8FD1\u4F1A\u8BDD\u8BB0\u5F55\uFF1A", ...lines].join(`
`);
}
function renderHelpText() {
  return [
    "\u53EF\u7528\u547D\u4EE4\uFF1A",
    "/help \u67E5\u770B\u5E2E\u52A9",
    "/model \u67E5\u770B\u5F53\u524D\u4F1A\u8BDD\u6A21\u578B\u548C\u53EF\u9009\u6A21\u578B\u5217\u8868",
    "/model <\u7F16\u53F7\u6216\u6A21\u578B\u540D> \u5207\u6362\u5F53\u524D\u4F1A\u8BDD\u6A21\u578B",
    "/model default \u6062\u590D\u9ED8\u8BA4\u6A21\u578B",
    "/history \u67E5\u770B\u6700\u8FD1\u4F1A\u8BDD\u8BB0\u5F55",
    "/reset \u6E05\u7A7A\u5F53\u524D\u4F1A\u8BDD\u8BB0\u5F55"
  ].join(`
`);
}
function renderModelMenu(chatKey) {
  const currentModel = getChatModel(chatKey);
  const defaultModel = getDefaultCodexModel() || "\u672A\u914D\u7F6E";
  const availableModels = getAvailableModels();
  const header = [
    `\u5F53\u524D\u4F1A\u8BDD\u6A21\u578B\uFF1A${currentModel || `default (${defaultModel})`}`,
    `\u9ED8\u8BA4\u6A21\u578B\uFF1A${defaultModel}`
  ];
  if (!availableModels.length) {
    return [
      ...header,
      "\u672A\u627E\u5230\u672C\u673A\u6A21\u578B\u7F13\u5B58\uFF0C\u53EF\u76F4\u63A5\u53D1\u9001 /model <\u6A21\u578B\u540D> \u624B\u52A8\u5207\u6362\u3002"
    ].join(`
`);
  }
  const lines = availableModels.slice(0, 12).map((model, index) => {
    const mark = model.slug === currentModel ? " [\u5F53\u524D]" : model.slug === defaultModel && !currentModel ? " [\u9ED8\u8BA4]" : "";
    return `${index + 1}. ${model.slug}${mark}`;
  });
  return [
    ...header,
    "\u53EF\u9009\u6A21\u578B\uFF1A",
    ...lines,
    "\u53D1\u9001 /model <\u7F16\u53F7> \u6216 /model <\u6A21\u578B\u540D> \u5207\u6362\u3002"
  ].join(`
`);
}
function decodeXmlEntities(text) {
  return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}
function xmlToPlainText(xml) {
  return decodeXmlEntities(xml.replace(/<w:tab\/>/g, "\t").replace(/<\/w:p>/g, `
`).replace(/<w:br\/>/g, `
`).replace(/<[^>]+>/g, "").replace(/\n{3,}/g, `

`)).trim();
}
function sanitizeFilename(name) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "attachment";
}
function getAttachmentExtension(fileName) {
  return path4.extname(fileName).toLowerCase();
}
function getAttachmentsDir(chatKey) {
  const dir = path4.join(BRIDGE_STATE_DIR, "attachments", sanitizeFilename(chatKey));
  fs4.mkdirSync(dir, { recursive: true });
  return dir;
}
function saveAttachmentFiles(params) {
  ensureBridgeStateDir();
  const dir = getAttachmentsDir(params.chatKey);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const baseName = `${stamp}-${sanitizeFilename(path4.basename(params.fileName))}`;
  const savedFilePath = path4.join(dir, baseName);
  fs4.writeFileSync(savedFilePath, params.buffer);
  let extractedTextPath;
  if (params.extractedText) {
    extractedTextPath = path4.join(dir, `${baseName}.txt`);
    fs4.writeFileSync(extractedTextPath, params.extractedText, "utf-8");
  }
  return { savedFilePath, extractedTextPath };
}
function extractZipEntry(zipFile, entry) {
  const result = spawnSync("unzip", ["-p", zipFile, entry], {
    encoding: "utf-8",
    maxBuffer: 8388608
  });
  if (result.error) {
    throw new Error("\u7CFB\u7EDF\u7F3A\u5C11 unzip \u547D\u4EE4\uFF0C\u65E0\u6CD5\u63D0\u53D6 docx \u5185\u5BB9");
  }
  if (result.status !== 0 || !result.stdout) {
    return "";
  }
  return result.stdout;
}
function extractDocxTextFromBuffer(buffer, fileName) {
  const tempDir = mkdtempSync(path4.join(os.tmpdir(), "wechat-docx-"));
  const tempFile = path4.join(tempDir, fileName || "upload.docx");
  try {
    writeFileSync(tempFile, buffer);
    const entries = [
      "word/document.xml",
      "word/header1.xml",
      "word/header2.xml",
      "word/footer1.xml",
      "word/footer2.xml",
      "word/footnotes.xml",
      "word/endnotes.xml"
    ];
    const combined = entries.map((entry) => extractZipEntry(tempFile, entry)).filter(Boolean).map(xmlToPlainText).filter(Boolean).join(`

`);
    return combined.trim();
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}
function extractPlainTextFromBuffer(buffer) {
  return buffer.toString("utf-8").replace(/^\uFEFF/, "").trim();
}
function extractAttachmentText(buffer, fileName) {
  const ext = getAttachmentExtension(fileName);
  if (ext === ".docx") {
    return extractDocxTextFromBuffer(buffer, path4.basename(fileName));
  }
  if (TEXT_ATTACHMENT_EXTENSIONS.has(ext)) {
    return extractPlainTextFromBuffer(buffer);
  }
  return null;
}
function describeAttachmentCapability(fileName) {
  const ext = getAttachmentExtension(fileName);
  if (ext === ".docx") {
    return "\u652F\u6301\u81EA\u52A8\u63D0\u53D6 docx \u6B63\u6587\u3002";
  }
  if (TEXT_ATTACHMENT_EXTENSIONS.has(ext)) {
    return `\u652F\u6301\u81EA\u52A8\u8BFB\u53D6 ${ext || "\u6587\u672C"} \u6587\u4EF6\u5185\u5BB9\u3002`;
  }
  return "\u5F53\u524D\u4E0D\u4F1A\u81EA\u52A8\u89E3\u6790\u8BE5\u683C\u5F0F\u6B63\u6587\uFF0C\u4F46\u5DF2\u5C06\u539F\u59CB\u6587\u4EF6\u8DEF\u5F84\u63D0\u4F9B\u7ED9 Codex\u3002";
}
async function buildAttachmentContext(chatKey, extracted, fileItem) {
  if (extracted.msgType !== "file" || !fileItem?.file_name) {
    return null;
  }
  const fileName = fileItem.file_name;
  const mediaInfo = getFileMediaDownloadInfo(fileItem);
  if (!mediaInfo.cdnUrl && !mediaInfo.encryptQueryParam && !mediaInfo.fullUrl || !mediaInfo.aesKey) {
    appendLogLine("codex-bridge", "error", "attachment_missing_fields", {
      file_name: fileName,
      has_cdn_url: Boolean(mediaInfo.cdnUrl),
      has_encrypt_query_param: Boolean(mediaInfo.encryptQueryParam),
      has_full_url: Boolean(mediaInfo.fullUrl),
      has_aes_key: Boolean(mediaInfo.aesKey),
      has_media_id: Boolean(mediaInfo.mediaId),
      file_size: fileItem.file_size ?? null,
      item_keys: Object.keys(fileItem)
    });
    return {
      summary: `\u7528\u6237\u53D1\u9001\u4E86\u6587\u4EF6 ${fileName}\uFF0C\u4F46\u5FAE\u4FE1\u672A\u63D0\u4F9B\u5B8C\u6574\u4E0B\u8F7D\u4FE1\u606F\u3002${describeAttachmentCapability(fileName)}`
    };
  }
  if ((fileItem.file_size || 0) > MAX_ATTACHMENT_DOWNLOAD_BYTES) {
    appendLogLine("codex-bridge", "info", "attachment_skipped", {
      file_name: fileName,
      reason: "file_too_large",
      file_size: fileItem.file_size ?? null
    });
    return {
      summary: `\u7528\u6237\u53D1\u9001\u4E86\u6587\u4EF6 ${fileName}\uFF0C\u4F46\u6587\u4EF6\u8D85\u8FC7 ${Math.floor(MAX_ATTACHMENT_DOWNLOAD_BYTES / 1048576)} MB\uFF0C\u5F53\u524D\u4E0D\u4F1A\u81EA\u52A8\u4E0B\u8F7D\u3002`
    };
  }
  try {
    const buffer = await downloadAndDecryptMedia({
      cdnUrl: mediaInfo.fullUrl || mediaInfo.cdnUrl,
      encryptQueryParam: mediaInfo.encryptQueryParam
    }, mediaInfo.aesKey);
    const shouldExtractText = buffer.length <= MAX_ATTACHMENT_EXTRACT_BYTES;
    const extractedText = shouldExtractText ? extractAttachmentText(buffer, fileName) : null;
    const saved = saveAttachmentFiles({
      chatKey,
      fileName,
      buffer,
      extractedText: extractedText || undefined
    });
    appendLogLine("codex-bridge", "info", "attachment_processed", {
      file_name: fileName,
      file_size: fileItem.file_size ?? buffer.length,
      saved_file_path: saved.savedFilePath,
      extracted_text_path: saved.extractedTextPath ?? null,
      extracted: Boolean(extractedText),
      extraction_skipped_for_size: !shouldExtractText,
      extension: getAttachmentExtension(fileName) || null
    });
    if (!shouldExtractText) {
      return {
        summary: `\u7528\u6237\u53D1\u9001\u4E86\u6587\u4EF6 ${fileName}\uFF0C\u5DF2\u4FDD\u5B58\u5230\u672C\u5730 ${saved.savedFilePath}\uFF0C\u4F46\u6587\u4EF6\u8D85\u8FC7 ${Math.floor(MAX_ATTACHMENT_EXTRACT_BYTES / 1048576)} MB\uFF0C\u5F53\u524D\u4E0D\u4F1A\u81EA\u52A8\u63D0\u53D6\u6B63\u6587\u3002`,
        savedFilePath: saved.savedFilePath
      };
    }
    if (!extractedText) {
      return {
        summary: `\u7528\u6237\u53D1\u9001\u4E86\u6587\u4EF6 ${fileName}\uFF0C\u5DF2\u4FDD\u5B58\u5230\u672C\u5730 ${saved.savedFilePath}\u3002${describeAttachmentCapability(fileName)}`,
        savedFilePath: saved.savedFilePath
      };
    }
    return {
      summary: `\u7528\u6237\u53D1\u9001\u4E86\u6587\u4EF6 ${fileName}\uFF0C\u5DF2\u4FDD\u5B58\u5230\u672C\u5730 ${saved.savedFilePath} \u5E76\u81EA\u52A8\u63D0\u53D6\u53EF\u8BFB\u6B63\u6587\u3002`,
      extractedText: extractedText.slice(0, MAX_ATTACHMENT_PROMPT_CHARS),
      savedFilePath: saved.savedFilePath,
      extractedTextPath: saved.extractedTextPath
    };
  } catch (err) {
    appendLogLine("codex-bridge", "error", "attachment_extract_failed", {
      file_name: fileName,
      has_cdn_url: Boolean(mediaInfo.cdnUrl),
      has_encrypt_query_param: Boolean(mediaInfo.encryptQueryParam),
      has_full_url: Boolean(mediaInfo.fullUrl),
      has_aes_key: Boolean(mediaInfo.aesKey),
      has_media_id: Boolean(mediaInfo.mediaId),
      file_size: fileItem.file_size ?? null,
      item_keys: Object.keys(fileItem),
      error: String(err)
    });
    return {
      summary: `\u7528\u6237\u53D1\u9001\u4E86\u6587\u4EF6 ${fileName}\uFF0C\u4F46\u5904\u7406\u5931\u8D25\uFF1A${String(err)}`.slice(0, 300)
    };
  }
}
async function getUpdates(baseUrl, token, getUpdatesBuf) {
  try {
    const raw = await apiFetch({
      baseUrl,
      endpoint: "ilink/bot/getupdates",
      body: JSON.stringify({
        get_updates_buf: getUpdatesBuf,
        base_info: { channel_version: CHANNEL_VERSION }
      }),
      token,
      timeoutMs: LONG_POLL_TIMEOUT_MS
    });
    return JSON.parse(raw);
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ret: 0, msgs: [], get_updates_buf: getUpdatesBuf };
    }
    throw err;
  }
}
function generateClientId() {
  return `codex-bridge:${Date.now()}-${crypto2.randomBytes(4).toString("hex")}`;
}
async function sendTextMessage(baseUrl, token, to, text, contextToken) {
  await apiFetch({
    baseUrl,
    endpoint: "ilink/bot/sendmessage",
    body: JSON.stringify({
      msg: {
        from_user_id: "",
        to_user_id: to,
        client_id: generateClientId(),
        message_type: MSG_TYPE_BOT,
        message_state: MSG_STATE_FINISH,
        item_list: [{ type: MSG_ITEM_TEXT, text_item: { text } }],
        context_token: contextToken
      },
      base_info: { channel_version: CHANNEL_VERSION }
    }),
    token,
    timeoutMs: 15000
  });
}
async function getTypingTicket(baseUrl, token, toUserId, contextToken) {
  try {
    const raw = await apiFetch({
      baseUrl,
      endpoint: "ilink/bot/getconfig",
      body: JSON.stringify({
        to_user_id: toUserId,
        context_token: contextToken,
        base_info: { channel_version: CHANNEL_VERSION }
      }),
      token,
      timeoutMs: 5000
    });
    const resp = JSON.parse(raw);
    return resp.typing_ticket ?? null;
  } catch {
    return null;
  }
}
async function sendTyping(baseUrl, token, toUserId, contextToken, typingTicket) {
  await apiFetch({
    baseUrl,
    endpoint: "ilink/bot/sendtyping",
    body: JSON.stringify({
      to_user_id: toUserId,
      typing_ticket: typingTicket,
      context_token: contextToken,
      base_info: { channel_version: CHANNEL_VERSION }
    }),
    token,
    timeoutMs: 5000
  });
}
async function showTypingIndicator(baseUrl, token, toUserId, contextToken) {
  try {
    const ticket = await getTypingTicket(baseUrl, token, toUserId, contextToken);
    if (ticket) {
      await sendTyping(baseUrl, token, toUserId, contextToken, ticket);
    }
  } catch {}
}
function tailText(text, maxChars) {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars)
    return trimmed;
  return trimmed.slice(trimmed.length - maxChars);
}
function getCodexSandbox() {
  const value = process.env.CODEX_BRIDGE_SANDBOX;
  if (value === "read-only" || value === "workspace-write" || value === "danger-full-access") {
    return value;
  }
  return "read-only";
}
function getCodexTimeoutMs() {
  const raw = Number(process.env.CODEX_BRIDGE_TIMEOUT_MS || "300000");
  if (!Number.isFinite(raw) || raw < 1e4)
    return 300000;
  return raw;
}
function getCodexBin() {
  const bin = process.env.CODEX_BRIDGE_BIN?.trim();
  return bin || "codex";
}
function getCodexWorkingDir() {
  const cwd = process.env.CODEX_BRIDGE_CWD?.trim();
  return cwd || process.cwd();
}
function verifyCodexCli() {
  const codexBin = getCodexBin();
  const result = spawnSync(codexBin, ["--version"], {
    env: {
      ...process.env,
      OTEL_SDK_DISABLED: process.env.OTEL_SDK_DISABLED || "true"
    },
    encoding: "utf-8"
  });
  if (result.error) {
    throw new Error(`\u627E\u4E0D\u5230 Codex CLI: ${codexBin}`);
  }
  if (result.status !== 0) {
    const detail = [result.stderr, result.stdout].filter(Boolean).join(`
`).trim();
    throw new Error(`Codex CLI \u81EA\u68C0\u5931\u8D25: ${codexBin}${detail ? `
${tailText(detail, 500)}` : ""}`);
  }
}
function splitForWechat(text) {
  const normalized = text.replace(/\r\n/g, `
`).trim();
  if (!normalized)
    return ["\u6211\u8FD9\u8FB9\u6CA1\u6709\u62FF\u5230\u53EF\u53D1\u9001\u7684\u56DE\u590D\u3002"];
  const maxChars = 900;
  const chunks = [];
  let rest = normalized;
  while (rest.length > maxChars) {
    let cut = rest.lastIndexOf(`
`, maxChars);
    if (cut < 200)
      cut = maxChars;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) {
    chunks.push(rest);
  }
  return chunks.filter(Boolean);
}
function buildPrompt(params) {
  const languageHint = "\u9ED8\u8BA4\u4F7F\u7528\u7B80\u4F53\u4E2D\u6587\u56DE\u590D\uFF0C\u9664\u975E\u7528\u6237\u660E\u786E\u4F7F\u7528\u5176\u4ED6\u8BED\u8A00\u3002";
  const systemPrompt = process.env.CODEX_BRIDGE_SYSTEM_PROMPT?.trim() || [
    "\u4F60\u73B0\u5728\u901A\u8FC7\u5FAE\u4FE1\u4E0E\u7528\u6237\u5BF9\u8BDD\u3002",
    "\u56DE\u590D\u5FC5\u987B\u662F\u7EAF\u6587\u672C\uFF0C\u4E0D\u8981\u4F7F\u7528 Markdown\u3001\u4EE3\u7801\u5757\u3001\u8868\u683C\u6216\u9879\u76EE\u7B26\u53F7\u5C42\u7EA7\u3002",
    "\u56DE\u590D\u4FDD\u6301\u7B80\u6D01\uFF0C\u9002\u5408\u804A\u5929\u5E94\u7528\uFF1B\u9664\u975E\u7528\u6237\u8981\u6C42\u8BE6\u7EC6\u5C55\u5F00\uFF0C\u5426\u5219\u63A7\u5236\u5728 8 \u53E5\u4EE5\u5185\u3002",
    "\u5982\u679C\u7528\u6237\u53D1\u9001\u7684\u662F\u56FE\u7247\u3001\u6587\u4EF6\u3001\u89C6\u9891\u7B49\u5360\u4F4D\u5185\u5BB9\uFF0C\u800C\u4F60\u65E0\u6CD5\u76F4\u63A5\u770B\u5230\u5185\u5BB9\uFF0C\u5C31\u660E\u786E\u8BF4\u660E\u4F60\u5DF2\u6536\u5230\u5E76\u8BF4\u660E\u4F60\u5F53\u524D\u80FD\u505A\u4EC0\u4E48\u3002",
    "\u5982\u679C\u7528\u6237\u8981\u6C42\u6267\u884C\u4ED3\u5E93\u76F8\u5173\u5206\u6790\uFF0C\u4F60\u53EF\u4EE5\u7ED3\u5408\u5F53\u524D\u5DE5\u4F5C\u76EE\u5F55\u5185\u5BB9\u4F5C\u7B54\u3002",
    languageHint
  ].join(`
`);
  const chatKind = params.isGroup ? "\u7FA4\u804A" : "\u79C1\u804A";
  const history = formatHistory(params.chatKey);
  return [
    systemPrompt,
    "",
    `\u5F53\u524D\u4F1A\u8BDD\u7C7B\u578B: ${chatKind}`,
    `\u53D1\u4FE1\u4EBA: ${params.senderShort} (${params.senderId})`,
    `\u6D88\u606F\u7C7B\u578B: ${params.msgType}`,
    "",
    "\u6700\u8FD1\u5BF9\u8BDD\u5386\u53F2\uFF1A",
    history,
    "",
    "\u6700\u65B0\u6536\u5230\u7684\u5FAE\u4FE1\u6D88\u606F\uFF1A",
    params.incomingText,
    params.attachmentContext ? `
\u9644\u4EF6\u8BF4\u660E\uFF1A
${params.attachmentContext.summary}` : "",
    params.attachmentContext?.savedFilePath ? `
\u539F\u59CB\u9644\u4EF6\u8DEF\u5F84\uFF1A
${params.attachmentContext.savedFilePath}` : "",
    params.attachmentContext?.extractedTextPath ? `
\u63D0\u53D6\u6587\u672C\u6587\u4EF6\u8DEF\u5F84\uFF1A
${params.attachmentContext.extractedTextPath}` : "",
    params.attachmentContext?.extractedText ? `
\u63D0\u53D6\u5230\u7684\u9644\u4EF6\u6B63\u6587\uFF08\u53EF\u80FD\u622A\u65AD\uFF09\uFF1A
${params.attachmentContext.extractedText}` : "",
    "",
    "\u8BF7\u76F4\u63A5\u8F93\u51FA\u4F60\u8981\u53D1\u56DE\u5FAE\u4FE1\u7684\u6700\u7EC8\u6587\u672C\uFF0C\u4E0D\u8981\u52A0\u89E3\u91CA\u3002"
  ].filter(Boolean).join(`
`);
}
async function runCodexReply(prompt, model) {
  const outputFile = path4.join(os.tmpdir(), `codex-bridge-${Date.now()}-${crypto2.randomBytes(4).toString("hex")}.txt`);
  const sandbox = getCodexSandbox();
  const workingDir = getCodexWorkingDir();
  const timeoutMs = getCodexTimeoutMs();
  const codexBin = getCodexBin();
  const args = [
    "exec",
    "--skip-git-repo-check",
    "-s",
    sandbox,
    "-C",
    workingDir,
    "-o",
    outputFile,
    prompt
  ];
  if (model) {
    args.splice(2, 0, "-m", model);
  }
  return await new Promise((resolve, reject) => {
    const child = spawn(codexBin, args, {
      env: {
        ...process.env,
        OTEL_SDK_DISABLED: process.env.OTEL_SDK_DISABLED || "true"
      },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`Codex timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        const output = fs4.existsSync(outputFile) ? fs4.readFileSync(outputFile, "utf-8").trim() : "";
        try {
          fs4.unlinkSync(outputFile);
        } catch {}
        if (code === 0 && output) {
          resolve(output);
          return;
        }
        const details = tailText([stderr, stdout].filter(Boolean).join(`
`), 1500);
        reject(new Error(`Codex exited with code ${code ?? -1}${details ? `
${details}` : ""}`));
      } catch (err) {
        reject(err);
      }
    });
  });
}
var chatChains = new Map;
function enqueueChat(chatKey, job) {
  const previous = chatChains.get(chatKey) || Promise.resolve();
  const next = previous.catch(() => {}).then(job).finally(() => {
    if (chatChains.get(chatKey) === next) {
      chatChains.delete(chatKey);
    }
  });
  chatChains.set(chatKey, next);
  next.catch((err) => {
    logError(`\u4F1A\u8BDD ${chatKey} \u5904\u7406\u5931\u8D25: ${String(err)}`);
  });
}
async function sendBridgeReply(account, replyTarget, contextToken, text) {
  for (const chunk of splitForWechat(text)) {
    await sendTextMessage(account.baseUrl, account.token, replyTarget, chunk, contextToken);
  }
}
async function processInboundMessage(params) {
  const contextToken = params.freshContextToken || getCachedContextToken(params.replyTarget);
  if (!contextToken) {
    logError(`\u7F3A\u5C11 context_token\uFF0C\u65E0\u6CD5\u56DE\u590D ${params.replyTarget}`);
    return;
  }
  if (params.freshContextToken) {
    showTypingIndicator(params.account.baseUrl, params.account.token, params.typingTarget, params.freshContextToken).catch(() => {});
  }
  const sessionCommand = parseSessionCommand(params.extracted.text);
  if (sessionCommand) {
    let replyText = "";
    if (sessionCommand.kind === "help") {
      replyText = renderHelpText();
    } else if (sessionCommand.kind === "history") {
      replyText = renderRecentHistory(params.chatKey);
    } else if (sessionCommand.kind === "reset-chat") {
      clearChatHistory(params.chatKey);
      replyText = "\u5F53\u524D\u4F1A\u8BDD\u8BB0\u5F55\u5DF2\u6E05\u7A7A\u3002";
    } else if (sessionCommand.kind === "show-model") {
      replyText = renderModelMenu(params.chatKey);
    } else if (sessionCommand.kind === "reset-model") {
      setChatModel(params.chatKey, undefined);
      replyText = `\u5F53\u524D\u4F1A\u8BDD\u5DF2\u6062\u590D\u4E3A Codex \u9ED8\u8BA4\u6A21\u578B\uFF1A${getDefaultCodexModel() || "\u672A\u914D\u7F6E"}`;
    } else {
      const resolvedModel = resolveModelSelection(sessionCommand.model || "");
      if (!resolvedModel) {
        replyText = renderModelMenu(params.chatKey);
      } else {
        setChatModel(params.chatKey, resolvedModel);
        replyText = `\u5F53\u524D\u4F1A\u8BDD\u6A21\u578B\u5DF2\u5207\u6362\u4E3A\uFF1A${resolvedModel}`;
      }
    }
    appendLogLine("codex-bridge", "info", "session_command", {
      chat_key: params.chatKey,
      sender_id: params.senderId,
      reply_target: params.replyTarget,
      command: params.extracted.text,
      result: replyText
    });
    await sendBridgeReply(params.account, params.replyTarget, contextToken, replyText);
    log(`\u4F1A\u8BDD ${params.chatKey} \u66F4\u65B0\u6A21\u578B\u8BBE\u7F6E: ${replyText}`);
    return;
  }
  appendHistory(params.chatKey, "user", params.extracted.text);
  try {
    const currentModel = getChatModel(params.chatKey);
    const attachmentContext = await buildAttachmentContext(params.chatKey, params.extracted, params.fileItem);
    appendLogLine("codex-bridge", "info", "inbound_message", {
      chat_key: params.chatKey,
      sender_id: params.senderId,
      sender: params.senderShort,
      reply_target: params.replyTarget,
      is_group: params.isGroup,
      msg_type: params.extracted.msgType,
      file_name: params.fileItem?.file_name ?? null,
      saved_file_path: attachmentContext?.savedFilePath ?? null,
      extracted_text_path: attachmentContext?.extractedTextPath ?? null,
      model: currentModel || null,
      ...params.extracted.msgType === "file" ? {} : { text: params.extracted.text }
    });
    const prompt = buildPrompt({
      chatKey: params.chatKey,
      senderId: params.senderId,
      senderShort: params.senderShort,
      isGroup: params.isGroup,
      msgType: params.extracted.msgType,
      incomingText: params.extracted.text,
      attachmentContext
    });
    const reply = await runCodexReply(prompt, currentModel);
    appendHistory(params.chatKey, "assistant", reply);
    appendLogLine("codex-bridge", "info", "outbound_reply", {
      chat_key: params.chatKey,
      reply_target: params.replyTarget,
      model: currentModel || null,
      text: reply
    });
    await sendBridgeReply(params.account, params.replyTarget, contextToken, reply);
    log(`\u5DF2\u56DE\u590D ${params.replyTarget}${currentModel ? ` model=${currentModel}` : ""}`);
  } catch (err) {
    logError(`Codex \u8C03\u7528\u5931\u8D25: ${String(err)}`);
    const userFacing = process.env.CODEX_BRIDGE_DEBUG === "1" ? `\u8C03\u7528 Codex \u5931\u8D25\uFF1A${String(err).replace(/\s+/g, " ").slice(0, 500)}` : "\u6211\u8FD9\u8FB9\u8C03\u7528 Codex \u5931\u8D25\u4E86\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002";
    appendLogLine("codex-bridge", "error", "codex_failure", {
      chat_key: params.chatKey,
      reply_target: params.replyTarget,
      model: getChatModel(params.chatKey) || null,
      error: String(err),
      user_facing: userFacing
    });
    await sendBridgeReply(params.account, params.replyTarget, contextToken, userFacing);
  }
}
async function startPolling(account) {
  const { baseUrl, token } = account;
  let getUpdatesBuf = "";
  let consecutiveFailures = 0;
  try {
    if (fs4.existsSync(SYNC_BUF_FILE)) {
      getUpdatesBuf = fs4.readFileSync(SYNC_BUF_FILE, "utf-8");
      log(`\u6062\u590D\u4E0A\u6B21\u540C\u6B65\u72B6\u6001 (${getUpdatesBuf.length} bytes)`);
    }
  } catch {}
  log(`\u5F00\u59CB\u76D1\u542C\u5FAE\u4FE1\u6D88\u606F\u5E76\u8F6C\u53D1\u7ED9 Codex\uFF0Cbin=${getCodexBin()} sandbox=${getCodexSandbox()} cwd=${getCodexWorkingDir()}`);
  while (true) {
    try {
      const resp = await getUpdates(baseUrl, token, getUpdatesBuf);
      const isError = resp.ret !== undefined && resp.ret !== 0 || resp.errcode !== undefined && resp.errcode !== 0;
      if (isError) {
        consecutiveFailures++;
        logError(`getUpdates \u5931\u8D25: ret=${resp.ret} errcode=${resp.errcode} errmsg=${resp.errmsg ?? ""}`);
        if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          consecutiveFailures = 0;
          await new Promise((resolve) => setTimeout(resolve, BACKOFF_DELAY_MS));
        } else {
          await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        }
        continue;
      }
      consecutiveFailures = 0;
      if (resp.get_updates_buf) {
        getUpdatesBuf = resp.get_updates_buf;
        try {
          ensureCredentialsDir();
          fs4.writeFileSync(SYNC_BUF_FILE, getUpdatesBuf, "utf-8");
        } catch {}
      }
      for (const msg of resp.msgs ?? []) {
        if (msg.message_type !== MSG_TYPE_USER)
          continue;
        const extracted = extractContent(msg);
        if (!extracted)
          continue;
        const fileItem = getFirstFileItem(msg);
        if (extracted.msgType === "file") {
          appendLogLine("codex-bridge", "info", "wechat_file_item_raw", {
            from_user_id: msg.from_user_id ?? null,
            group_id: msg.group_id ?? null,
            context_token_present: Boolean(msg.context_token),
            item_list_length: msg.item_list?.length ?? 0,
            file_item: sanitizeFileItemForLog(fileItem)
          });
        }
        const senderId = normalizeWechatId(msg.from_user_id) || "unknown";
        const groupId = normalizeWechatId(msg.group_id);
        const isGroup = Boolean(groupId);
        const replyTarget = isGroup ? groupId : senderId;
        const chatKey = replyTarget;
        const senderShort = senderId.split("@")[0] || senderId;
        if (msg.context_token) {
          cacheContextToken(replyTarget, msg.context_token);
          if (isGroup) {
            cacheContextToken(senderId, msg.context_token);
          }
        }
        const canReply = Boolean(getCachedContextToken(replyTarget));
        log(`\u6536\u5230${isGroup ? "\u7FA4" : "\u79C1"}\u6D88\u606F [${extracted.msgType}]: from=${senderShort}${isGroup ? ` group=${groupId}` : ""} can_reply=${canReply}`);
        if (!canReply) {
          logError(`\u6D88\u606F\u7F3A\u5C11 context_token: from=${senderId}`);
          continue;
        }
        enqueueChat(chatKey, async () => {
          await processInboundMessage({
            account,
            chatKey,
            replyTarget,
            typingTarget: senderId,
            senderId,
            senderShort,
            isGroup,
            extracted,
            fileItem,
            freshContextToken: msg.context_token
          });
        });
      }
    } catch (err) {
      consecutiveFailures++;
      logError(`\u8F6E\u8BE2\u5F02\u5E38: ${String(err)}`);
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        consecutiveFailures = 0;
        await new Promise((resolve) => setTimeout(resolve, BACKOFF_DELAY_MS));
      } else {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
  }
}
async function main() {
  const workingDir = getCodexWorkingDir();
  if (!fs4.existsSync(workingDir)) {
    throw new Error(`CODEX_BRIDGE_CWD \u4E0D\u5B58\u5728: ${workingDir}`);
  }
  verifyCodexCli();
  let account = loadCredentials();
  if (!account) {
    account = await doQRLogin(DEFAULT_BASE_URL);
    if (!account) {
      process.exit(1);
    }
  } else {
    log(`\u4F7F\u7528\u5DF2\u4FDD\u5B58\u8D26\u53F7: ${account.accountId}`);
  }
  await startPolling(account);
}
main().catch((err) => {
  logError(`Fatal: ${String(err)}`);
  process.exit(1);
});

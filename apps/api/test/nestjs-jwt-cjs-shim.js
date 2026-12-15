/**
 * Shim CJS cho @nestjs/jwt v12 (package ESM-only).
 * Chỉ dùng trong unit test: bọc `jsonwebtoken` và giữ đúng contract mà AuthService dùng
 * (sign(payload, options), verify(token, options)).
 */
const jsonwebtoken = require("jsonwebtoken");

class JwtService {
  constructor(options = {}) {
    this.options = options || {};
  }

  getSecretKey(context) {
    if (context && context.secret) return context.secret;
    if (typeof this.options.secret === "string") return this.options.secret;
    const provider = this.options.secretOrKeyProvider;
    if (provider) return provider(null, context || {});
    return undefined;
  }

  sign(payload, options) {
    const opts = { ...(this.options.signOptions || {}), ...(options || {}) };
    const secret = this.getSecretKey(opts);
    const { secret: _s, secretOrKeyProvider: _p, ...signOpts } = opts;
    return jsonwebtoken.sign(payload, secret, signOpts);
  }

  verify(token, options) {
    const opts = { ...(this.options.verifyOptions || {}), ...(options || {}) };
    const secret = this.getSecretKey(opts);
    const { secret: _s, secretOrKeyProvider: _p, ...verifyOpts } = opts;
    return jsonwebtoken.verify(token, secret, verifyOpts);
  }

  decode(token, options) {
    return jsonwebtoken.decode(token, options);
  }
}

module.exports = { JwtService };

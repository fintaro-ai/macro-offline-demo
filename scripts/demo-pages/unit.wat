(module
  ;; 16-bit fractional coordinates independent of display resolution.
  (func (export "unit") (param f64) (result i32)
    local.get 0
    f64.const 65535
    f64.mul
    f64.nearest
    i32.trunc_f64_u))

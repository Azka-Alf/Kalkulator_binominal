"""Mesin hitung distribusi binomial dan rumusnya."""
import math

MAX_N = 1000


class InputError(ValueError):
    pass


def _number(value, name):
    # Terima koma desimal ala Indonesia: "0,5" = 0.5
    try:
        if isinstance(value, bool):
            raise ValueError
        num = float(value.strip().replace(",", ".") if isinstance(value, str) else value)
    except (TypeError, ValueError, OverflowError):
        raise InputError(f'Parameter "{name}" wajib diisi dengan angka.')
    if not math.isfinite(num):
        raise InputError(f'Parameter "{name}" wajib diisi dengan angka.')
    return num


def _integer(value, name, low, high):
    num = _number(value, name)
    if not num.is_integer() or not low <= num <= high:
        raise InputError(f'Parameter "{name}" harus bilangan bulat {low} sampai {high}.')
    return int(num)


def parse_np(data):
    n = _integer(data.get("n"), "n", 1, MAX_N)
    p = _number(data.get("p"), "p")
    if not 0 <= p <= 1:
        raise InputError('Parameter "p" harus antara 0 dan 1.')
    return n, p


def parse_npk(data):
    n, p = parse_np(data)
    return n, p, _integer(data.get("k"), "k", 0, n)


def parse_range(data, n):
    a = _integer(data.get("a"), "a", 0, n)
    return a, _integer(data.get("b"), "b", a, n)


def pmf_list(n, p):
    """P(X = k) untuk semua k, dihitung dalam logaritma agar stabil."""
    if p in (0, 1):
        sure = 0 if p == 0 else n
        return [1.0 if k == sure else 0.0 for k in range(n + 1)]
    log_p, log_q = math.log(p), math.log1p(-p)
    return [
        math.exp(math.lgamma(n + 1) - math.lgamma(k + 1) - math.lgamma(n - k + 1)
                 + k * log_p + (n - k) * log_q)
        for k in range(n + 1)
    ]


def _total(values):
    return min(math.fsum(values), 1.0)


def statistics(n, p):
    q = 1 - p
    var = n * p * q
    m = (n + 1) * p
    if p in (0, 1):
        mode = [0 if p == 0 else n]
    elif abs(m - round(m)) < 1e-9:
        mode = [round(m) - 1, round(m)]
    else:
        mode = [math.floor(m)]
    return {
        "mean": n * p,
        "variansi": var,
        "simpanganBaku": math.sqrt(var),
        "modus": mode,
        "skewness": (q - p) / math.sqrt(var) if var else None,
        "kurtosisEksesif": (1 - 6 * p * q) / var if var else None,
    }


def calculate(n, p, k):
    pmf = pmf_list(n, p)
    return {
        "input": {"n": n, "p": p, "k": k},
        "probabilitas": {
            "tepat": pmf[k],
            "palingBanyak": _total(pmf[: k + 1]),
            "kurangDari": _total(pmf[:k]),
            "palingSedikit": _total(pmf[k:]),
            "lebihDari": _total(pmf[k + 1:]),
        },
        "statistik": statistics(n, p),
    }


def between(n, p, a, b):
    return {"input": {"n": n, "p": p, "a": a, "b": b}, "probabilitas": _total(pmf_list(n, p)[a: b + 1])}


def distribution(n, p):
    pmf = pmf_list(n, p)
    return [
        {"k": k, "pmf": v, "cdf": _total(pmf[: k + 1]), "palingSedikit": _total(pmf[k:])}
        for k, v in enumerate(pmf)
    ]


def approximations(n, p, k):
    exact = pmf_list(n, p)[k]
    mean, sd = n * p, math.sqrt(n * p * (1 - p))
    phi = lambda z: 0.5 * (1 + math.erf(z / math.sqrt(2)))
    normal = phi((k + 0.5 - mean) / sd) - phi((k - 0.5 - mean) / sd) if sd else None
    poisson = math.exp(-mean + k * math.log(mean) - math.lgamma(k + 1)) if mean else float(k == 0)
    return {
        "input": {"n": n, "p": p, "k": k},
        "eksak": exact,
        "normal": {"nilai": normal, "layak": n * p >= 5 and n * (1 - p) >= 5,
                   "syarat": "np >= 5 dan n(1-p) >= 5"},
        "poisson": {"nilai": poisson, "layak": n >= 20 and p <= 0.05,
                    "syarat": "n >= 20 dan p <= 0,05"},
    }


FORMULAS = [
    {"id": i, "nama": nama, "teks": teks, "latex": latex}
    for i, nama, teks, latex in [
        ("kombinasi", "Koefisien binomial", "C(n,k) = n! / (k! (n-k)!)", r"\binom{n}{k}=\frac{n!}{k!\,(n-k)!}"),
        ("pmf", "Peluang tepat k (PMF)", "P(X=k) = C(n,k) p^k (1-p)^(n-k)", r"P(X=k)=\binom{n}{k}p^{k}(1-p)^{n-k}"),
        ("cdf", "Peluang kumulatif (CDF)", "P(X<=k) = jumlah P(X=i), i = 0..k", r"P(X\le k)=\sum_{i=0}^{k}P(X=i)"),
        ("paling-sedikit", "Peluang paling sedikit k", "P(X>=k) = 1 - P(X<=k-1)", r"P(X\ge k)=1-P(X\le k-1)"),
        ("rentang", "Peluang rentang", "P(a<=X<=b) = jumlah P(X=i), i = a..b", r"P(a\le X\le b)=\sum_{i=a}^{b}P(X=i)"),
        ("mean", "Rata-rata", "mu = n p", r"\mu=np"),
        ("variansi", "Variansi", "sigma^2 = n p (1-p)", r"\sigma^2=np(1-p)"),
        ("simpangan-baku", "Simpangan baku", "sigma = akar(n p (1-p))", r"\sigma=\sqrt{np(1-p)}"),
        ("skewness", "Kemencengan", "(1-2p) / akar(n p (1-p))", r"\gamma_1=\frac{1-2p}{\sqrt{np(1-p)}}"),
        ("normal", "Pendekatan Normal", "P(X=k) ~ P((k-0,5-mu)/sigma < Z < (k+0,5-mu)/sigma)",
         r"P(X=k)\approx\Phi\left(\frac{k+0.5-\mu}{\sigma}\right)-\Phi\left(\frac{k-0.5-\mu}{\sigma}\right)"),
        ("poisson", "Pendekatan Poisson", "P(X=k) ~ e^(-np) (np)^k / k!", r"P(X=k)\approx\frac{e^{-np}(np)^k}{k!}"),
    ]
]


def _fmt(x):
    if x == 0:
        return "0"
    return f"{x:.6e}" if abs(x) < 1e-6 else f"{x:.6f}".rstrip("0").rstrip(".")


def steps(n, p, k):
    result = calculate(n, p, k)
    pr, s = result["probabilitas"], result["statistik"]
    q = round(1 - p, 12)
    terms = [_fmt(v) for v in pmf_list(n, p)[: k + 1]]
    if len(terms) > 8:
        terms = terms[:3] + ["..."] + terms[-3:]
    rows = [
        ("Identifikasi parameter", f"n = {n}, p = {p}, k = {k}, q = 1 - p = {q}"),
        ("Koefisien binomial", f"C({n},{k}) = {math.comb(n, k)}"),
        ("Peluang tepat k", f"P(X={k}) = C({n},{k}) x {p}^{k} x {q}^{n - k} = {_fmt(pr['tepat'])}"),
        ("Peluang kumulatif", f"P(X<={k}) = {' + '.join(terms)} = {_fmt(pr['palingBanyak'])}"),
        ("Peluang paling sedikit k",
         f"P(X>={k}) = 1 - P(X<{k}) = 1 - {_fmt(pr['kurangDari'])} = {_fmt(pr['palingSedikit'])}"),
        ("Rata-rata dan simpangan baku",
         f"mu = {n} x {p} = {_fmt(s['mean'])}; sigma = akar({n} x {p} x {q}) = {_fmt(s['simpanganBaku'])}"),
    ]
    return [{"judul": j, "isi": i} for j, i in rows]

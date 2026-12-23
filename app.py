"""Kalkulator distribusi binomial (Flask). Jalankan: python app.py"""
import os
import time
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, Response, jsonify, render_template, request
from werkzeug.middleware.proxy_fix import ProxyFix

import binomial as bn
from case_study import ai_config, case_study, parse_options

load_dotenv(Path(__file__).with_name(".env"))
app = Flask(__name__, static_folder="public/static", static_url_path="/static")
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1)
app.json.sort_keys = False

PRESETS = [
    {"nama": "Lempar koin", "n": 10, "p": 0.5, "k": 5},
    {"nama": "Kontrol kualitas", "n": 50, "p": 0.02, "k": 2},
    {"nama": "Tingkat sukses tinggi", "n": 20, "p": 0.9, "k": 18},
    {"nama": "Kejadian langka", "n": 100, "p": 0.01, "k": 1},
]
_hits: dict[str, list[float]] = {}


@app.errorhandler(bn.InputError)
def input_error(err):
    return jsonify(error=str(err)), 400


@app.get("/")
def index():
    return render_template("index.html", presets=PRESETS)


@app.get("/api/hitung")
def hitung():
    return bn.calculate(*bn.parse_npk(request.args))


@app.get("/api/rentang")
def rentang():
    n, p = bn.parse_np(request.args)
    return bn.between(n, p, *bn.parse_range(request.args, n))


@app.get("/api/distribusi")
def distribusi():
    n, p = bn.parse_np(request.args)
    rows = bn.distribution(n, p)
    if request.args.get("format") == "csv":
        lines = ["k,pmf,cdf,paling_sedikit"]
        lines += [f"{r['k']},{r['pmf']},{r['cdf']},{r['palingSedikit']}" for r in rows]
        return Response("\n".join(lines), mimetype="text/csv",
                        headers={"Content-Disposition": f'attachment; filename="binomial_n{n}.csv"'})
    return {"input": {"n": n, "p": p}, "data": rows}


@app.get("/api/langkah")
def langkah():
    n, p, k = bn.parse_npk(request.args)
    return {"input": {"n": n, "p": p, "k": k}, "langkah": bn.steps(n, p, k)}


@app.get("/api/pendekatan")
def pendekatan():
    return bn.approximations(*bn.parse_npk(request.args))


@app.get("/api/rumus")
def rumus():
    return jsonify(bn.FORMULAS)


@app.get("/api/contoh")
def contoh():
    return jsonify(PRESETS)


@app.post("/api/studi-kasus")
def studi_kasus():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise bn.InputError("Isi permintaan harus berupa JSON.")
    ip, now = request.remote_addr, time.monotonic()
    recent = [t for t in _hits.get(ip, []) if now - t < 60]
    if len(recent) >= 10:
        return jsonify(error="Sudah 10 studi kasus dalam semenit. Tunggu sebentar."), 429
    _hits[ip] = recent + [now]
    return case_study(*bn.parse_npk(data), *parse_options(data), config=ai_config())


if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT") or 5000), debug=os.getenv("FLASK_DEBUG") == "1")

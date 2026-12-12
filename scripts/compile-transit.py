"""Compile a local GTFS directory or zip to deterministic, namespaced JSON."""
import argparse
import csv
import io
import json
import sqlite3
import tempfile
from pathlib import Path
from zipfile import ZipFile
from contextlib import ExitStack


def compile_feed(source, namespace, output):
    with ExitStack() as stack:
        archive = None if source.is_dir() else stack.enter_context(ZipFile(source))

        def rows(table):
            name = table + ".txt"
            if archive:
                entries = [path for path in archive.namelist() if Path(path).name == name]
                if len(entries) != 1:
                    raise ValueError(f"Expected one {name}")
                file = io.TextIOWrapper(archive.open(entries[0]), encoding="utf-8-sig", newline="")
            else:
                file = (source / name).open(encoding="utf-8-sig", newline="")
            with file:
                yield from csv.DictReader(file)

        def indexed(table, key):
            records = {}
            for row in rows(table):
                ident = row[key]
                if not ident or ident in records:
                    raise ValueError(f"Invalid or duplicate {key}: {ident}")
                records[ident] = row
            return records

        stops = indexed("stops", "stop_id")
        routes = indexed("routes", "route_id")
        trips = indexed("trips", "trip_id")
        calendar = indexed("calendar", "service_id")
        for trip in trips.values():
            if trip["route_id"] not in routes or trip["service_id"] not in calendar:
                raise ValueError("Unknown route or service")
        with tempfile.TemporaryDirectory() as scratch:
            db = sqlite3.connect(Path(scratch) / "times.db")
            stack.callback(db.close)
            db.execute("CREATE TABLE times(trip TEXT, seq INTEGER, stop TEXT, arrival TEXT, departure TEXT, PRIMARY KEY(trip,seq)) WITHOUT ROWID")
            def times():
                for row in rows("stop_times"):
                    if row["trip_id"] not in trips or row["stop_id"] not in stops:
                        raise ValueError("Unknown trip or stop")
                    yield (row["trip_id"], int(row["stop_sequence"]), row["stop_id"], row["arrival_time"], row["departure_time"])
            db.executemany("INSERT INTO times VALUES(?,?,?,?,?)", times())
            db.commit()
            with tempfile.NamedTemporaryFile(mode="w", dir=output.parent, delete=False) as file:
                temp = Path(file.name)
                try:
                    file.write('{"metadata":')
                    json.dump(dict(namespace=namespace, calendar=calendar, stops=stops, routes=routes), file, sort_keys=True)
                    file.write(',"trips":[')
                    for index, ident in enumerate(sorted(trips)):
                        if index:
                            file.write(",")
                        records = list(db.execute("SELECT stop,arrival,departure FROM times WHERE trip=? ORDER BY seq", (ident,)))
                        if len(records) < 2:
                            raise ValueError(f"Insufficient stops for {ident}")
                        json.dump(dict(trips[ident], times=records), file, sort_keys=True, separators=(",", ":"))
                    file.write("]}\n")
                    file.flush()
                    temp.replace(output)
                finally:
                    temp.unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("feed", type=Path)
    parser.add_argument("namespace")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    compile_feed(args.feed, args.namespace, args.output)

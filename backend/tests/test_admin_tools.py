"""Small pure functions behind the admin destination editor."""

from app.routers.admin_destinations import best_months, parse_months


def test_best_months_wraps_over_new_year():
    assert best_months([12, 1, 2, 3, 7, 8]) == "Dec–Mar, Jul–Aug"
    assert best_months([6, 7, 8, 9, 10]) == "Jun–Oct"
    assert best_months(list(range(1, 13))) == "All year"
    assert best_months([]) == ""


def test_parse_months_reads_old_text():
    assert parse_months("Jan–Mar") == [1, 2, 3]
    assert parse_months("Dec–Mar, Jul–Aug") == [12, 1, 2, 3, 7, 8]
    assert parse_months("Apr-Jun") == [4, 5, 6]
    assert parse_months("All year") == list(range(1, 13))
    assert parse_months("") == []


def test_round_trip():
    for months in ([1, 2, 3], [12, 1, 2], [5], [3, 5, 12]):
        assert sorted(parse_months(best_months(months))) == sorted(months)

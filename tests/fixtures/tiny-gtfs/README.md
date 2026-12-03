# tiny-gtfs

A synthetic GTFS feed written by hand for the import tests.
Its agency, routes and stops are invented.
It exercises a byte order mark (agency.txt), CRLF line ends (stop_times.txt), a quoted stop name with a comma, calendar_dates.txt additions and removals, a trip in frequencies.txt, transfers.txt, a blank time at the transfer stop, a train that does not pick up (pickup_type 1), a bus written past 24:00 and a train the next service day.

`../tiny-gtfs.zip` holds the same files, made with Info-ZIP:

    cd tests/fixtures/tiny-gtfs && zip -X -D ../tiny-gtfs.zip *.txt

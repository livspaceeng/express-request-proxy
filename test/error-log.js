/* eslint-disable no-console */
var assert = require('assert');
var supertest = require('supertest');
var proxy = require('..');
var setup = require('./setup');

describe('error log', function() {
  beforeEach(setup.beforeEach);
  afterEach(setup.afterEach);

  var originalLog = console.log;
  var lines;
  beforeEach(function() {
    lines = [];
    console.log = function() {
      lines.push(Array.prototype.join.call(arguments, ' '));
    };
    this.apiResponseStatus = 500;
    this.originHeaders = {'Set-Cookie': 'session=response-cookie'};
    this.proxyOptions.headers = {
      Authorization: 'Bearer access-token',
      'X-Client-Secret': 'client-secret',
      'X-Request-Id': 'request-1',
      traceparent: 'trace-1'
    };
  });
  afterEach(function() {
    console.log = originalLog;
  });

  function apiErrors() {
    return lines.filter(function(line) {
      return line.indexOf('__proxy_logger__api_errors') === 0;
    });
  }

  ['with an error handler', 'without an error handler'].forEach(function(name, i) {
    it('says what failed and logs no credential, ' + name, function(done) {
      var handler = function(resp, req, res) {
        if (resp && !res.headersSent) res.status(resp.statusCode).end();
      };
      this.server.get('/proxy', proxy(this.proxyOptions, i === 0 ? handler : undefined));

      supertest(this.server).get('/proxy?access_token=query-token')
        .set('Cookie', 'session=request-cookie')
        .expect(500)
        .end(function(err) {
          console.log = originalLog;
          if (err) return done(err);
          assert.equal(apiErrors().length, 1);
          var all = lines.join('\n');
          ['access-token', 'client-secret', 'request-cookie', 'response-cookie', 'query-token'].forEach(function(secret) {
            assert.equal(all.indexOf(secret), -1, secret + ' is in the log');
          });
          var logged = JSON.parse(apiErrors()[0].replace('__proxy_logger__api_errors ', ''));
          assert.deepEqual(logged, {
            statusCode: 500,
            request: {
              method: 'GET',
              uri: {host: 'localhost:5998', pathname: '/api'},
              headers: {'X-Request-Id': 'request-1', traceparent: 'trace-1'}
            }
          });
          done();
        });
    });
  });
});

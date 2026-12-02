import { Test } from '@nestjs/testing';
import { AuthController, CONFIRMED_PAGE } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthController;
  let service: Record<
    'signUp' | 'confirm' | 'logIn' | 'logOut' | 'me',
    jest.Mock
  >;

  beforeEach(async () => {
    service = {
      signUp: jest.fn().mockResolvedValue(undefined),
      confirm: jest.fn().mockResolvedValue(undefined),
      logIn: jest.fn().mockResolvedValue('session-token'),
      logOut: jest.fn().mockResolvedValue(undefined),
      me: jest.fn().mockReturnValue({ userId: 7 }),
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: service }],
    }).compile();
    controller = moduleRef.get(AuthController);
  });

  it('signUp calls service.signUp with email and password and returns nothing', async () => {
    const result = await controller.signUp({
      email: 'a@x.test',
      password: 'password1',
    });

    expect(service.signUp).toHaveBeenCalledWith('a@x.test', 'password1');
    expect(result).toBeUndefined();
  });

  it('confirm calls service.confirm with the token and returns CONFIRMED_PAGE', async () => {
    const result = await controller.confirm({ token: 'confirm-token' });

    expect(service.confirm).toHaveBeenCalledWith('confirm-token');
    expect(result).toBe(CONFIRMED_PAGE);
  });

  it('CONFIRMED_PAGE is an HTML page saying the email is confirmed', () => {
    expect(CONFIRMED_PAGE).toMatch(/^<!DOCTYPE html>[\s\S]*Email confirmed/i);
  });

  it('logIn calls service.logIn and returns { token }', async () => {
    const result = await controller.logIn({
      email: 'a@x.test',
      password: 'password1',
    });

    expect(service.logIn).toHaveBeenCalledWith('a@x.test', 'password1');
    expect(result).toEqual({ token: 'session-token' });
  });

  it('logOut calls service.logOut with the session token', async () => {
    await controller.logOut('session-token');

    expect(service.logOut).toHaveBeenCalledWith('session-token');
  });

  it('me calls service.me with the userId and returns its result', () => {
    const result = controller.me(7);

    expect(service.me).toHaveBeenCalledWith(7);
    expect(result).toEqual({ userId: 7 });
  });
});
